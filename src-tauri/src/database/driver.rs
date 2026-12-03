use super::SavedConnection;
use collab_database::ContractError as E;
use mssql_tds::{
    connection::{
        client_context::ClientContext,
        tds_client::{ExecuteOptions, ResultSet, StatementResult, TdsClient},
    },
    connection_provider::tds_connection_provider::TdsConnectionProvider,
    core::EncryptionSetting,
    datatypes::column_values::ColumnValues,
    error::Error,
};
use mssql_tds::{
    datatypes::{sql_string::SqlString, sqltypes::SqlType},
    message::parameters::rpc_parameters::{RpcParameter, StatusFlags},
};
use serde::{Deserialize, Serialize};
use std::{sync::Arc, time::Duration};
use tokio::sync::{Mutex, OwnedSemaphorePermit};
use tokio_util::sync::CancellationToken;

pub fn classify(error: Error) -> E {
    match error {
        Error::TlsError(_) | Error::TlsHandshakeError { .. } => E::TlsRejected,
        Error::TimeoutError(_) => E::Timeout,
        Error::OperationCancelledError(_) => E::Cancelled,
        Error::EncodedValueTooLong { .. } => E::LimitReached,
        Error::SqlServerError { diagnostics } => primary_error(&diagnostics)
            .map(|error| sql_server_error(error.number))
            .unwrap_or(E::QueryFailed),
        _ => E::ConnectionFailed,
    }
}

pub(super) fn primary_error(
    diagnostics: &mssql_tds::error::SqlServerDiagnostics,
) -> Option<&mssql_tds::error::SqlErrorInfo> {
    diagnostics
        .errors
        .iter()
        .find(|e| sql_server_error(e.number) != E::QueryFailed)
        .or_else(|| diagnostics.errors.first())
}

fn sql_server_error(number: u32) -> E {
    match number {
        18452 | 18456 => E::AuthenticationFailed,
        229 | 230 | 262 | 916 => E::PermissionDenied,
        911 | 4060 => E::DatabaseUnavailable,
        102 | 105 | 156 => E::SqlSyntax,
        208 => E::UnknownObject,
        207 | 4104 => E::UnknownColumn,
        209 => E::AmbiguousColumn,
        2705 | 2714 => E::NameAlreadyExists,
        2601 | 2627 => E::DuplicateKey,
        515 => E::RequiredValue,
        547 => E::ConstraintViolation,
        241 | 242 | 245 | 2628 | 8114 | 8115 | 8152 => E::InvalidValue,
        109 | 110 | 213 => E::ColumnCountMismatch,
        50000.. => E::RaisedException,
        8134 => E::DivisionByZero,
        1205 => E::Deadlock,
        1222 => E::DatabaseLocked,
        _ => E::QueryFailed,
    }
}

pub struct Live {
    pub(super) client: Mutex<Option<TdsClient>>,
    pub query: super::query::Runtime,
    pub cancel: CancellationToken,
    _permit: OwnedSemaphorePermit,
}
impl Live {
    pub async fn connect(
        config: &SavedConnection,
        database: &str,
        password: &str,
        cancel: CancellationToken,
        permit: OwnedSemaphorePermit,
    ) -> Result<Arc<Self>, E> {
        let mut context = ClientContext::default();
        context.user_name = config.username.clone();
        context.password = password.into();
        context.database = database.into();
        context.application_name = "CollabDatabase".into();
        context.connect_retry_count = 0;
        context.connect_timeout = 10;
        context.encryption_options.mode = EncryptionSetting::Required;
        context.encryption_options.trust_server_certificate = config.allow_untrusted_certificate;
        if !config.allow_untrusted_certificate {
            context.encryption_options.host_name_in_cert = Some(
                config
                    .certificate_hostname
                    .clone()
                    .unwrap_or_else(|| config.host.clone()),
            );
        }
        let provider = TdsConnectionProvider::new();
        let endpoint = format!("tcp:{},{}", config.host, config.port);
        let mut client = tokio::select! {
            biased;
            _ = cancel.cancelled() => return Err(E::WrongBinding),
            result = tokio::time::timeout(Duration::from_secs(12), provider.create_client(context, &endpoint, None)) => result.map_err(|_| E::Timeout)?.map_err(classify)?,
        };
        client.set_info_message_limits(256, 64 << 10);
        // Establish the application's explicit new-session baseline. User SQL can
        // still open transactions/change options; execution probes expose that.
        tokio::select! {biased;_ = cancel.cancelled()=>return Err(E::WrongBinding),result=tokio::time::timeout(Duration::from_secs(3),async {
            let mut result=client.execute("SET IMPLICIT_TRANSACTIONS OFF;".into(),ExecuteOptions::new().timeout_secs(2)).await.map_err(classify)?;
            while !matches!(result,StatementResult::End){result=client.advance().await.map_err(classify)?;}
            client.close_query().await.map_err(classify)
        })=>result.map_err(|_|E::Timeout)??};
        Ok(Arc::new(Self {
            client: Mutex::new(Some(client)),
            query: Default::default(),
            cancel,
            _permit: permit,
        }))
    }
    pub async fn metadata(&self, request: &MetadataRequest) -> Result<MetadataPage, E> {
        let mut guard = self.client.lock().await;
        let client = guard.as_mut().ok_or(E::ConnectionFailed)?;
        let (sql, parameters) = request.sql()?;
        let result = tokio::select! {
            biased;
            _ = self.cancel.cancelled() => Err(E::WrongBinding),
            result = tokio::time::timeout(Duration::from_secs(12), read_metadata(client, sql, parameters, request.page_size())) => result.unwrap_or(Err(E::Timeout)),
        };
        // A failed/dropped metadata response is never returned to the registry as
        // an apparently healthy socket. No reconnect/replay occurs implicitly.
        if result.is_err() {
            guard.take();
        }
        result
    }
}

#[derive(Clone, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum MetadataRequest {
    Completion {
        after: String,
        #[serde(default)]
        catalog: bool,
    },
    MariaTables {
        after: String,
    },
    MariaColumns {
        table: String,
        after: i32,
    },
    MariaIndexes {
        table: String,
        after: String,
    },
    Databases {
        after: String,
    },
    Schemas {
        after: i32,
    },
    Objects {
        schema_id: i32,
        after: i32,
    },
    Columns {
        object_id: i32,
        after: i32,
    },
    Indexes {
        object_id: i32,
        after: i32,
    },
}
impl MetadataRequest {
    pub(super) fn page_size(&self) -> usize {
        if matches!(self, Self::Completion { catalog: true, .. }) {
            1000
        } else {
            100
        }
    }

    fn sql(&self) -> Result<(String, Vec<RpcParameter>), E> {
        let (sql, values) = match self {
            Self::MariaTables { .. } | Self::MariaColumns { .. } | Self::MariaIndexes { .. } => return Err(E::InvalidParameter),
            Self::Completion { after, .. } => {
                let (object, column) = completion_cursor(after)?;
                ("SELECT TOP(@P3) CAST(CONCAT(o.object_id,':',c.column_id) AS nvarchar(40)),
                  CAST(c.name AS nvarchar(128)), CAST(o.name AS nvarchar(128)), CAST(s.name AS nvarchar(128))
                  FROM sys.objects o JOIN sys.schemas s ON o.schema_id=s.schema_id
                  JOIN sys.columns c ON c.object_id=o.object_id WHERE o.type IN ('U','V') AND o.is_ms_shipped=0
                  AND (o.object_id>@P1 OR (o.object_id=@P1 AND c.column_id>@P2)) ORDER BY o.object_id,c.column_id",
                 vec![SqlType::Int(Some(object)), SqlType::Int(Some(column)), SqlType::Int(Some(self.page_size() as i32 + 1))])
            }
            Self::Databases { after } => {
                if after.len()>512 || after.contains('\0') {return Err(E::InvalidParameter);}
                ("SELECT TOP(101) CAST(name AS nvarchar(128)), CAST(name AS nvarchar(128)), N'database', N'' FROM sys.databases WHERE HAS_DBACCESS(name)=1 AND state=0 AND name > @P1 ORDER BY name",vec![SqlType::NVarchar(Some(SqlString::from_utf8_string(after.clone())),512)])
            },
            Self::Schemas {after} => ("SELECT TOP(101) CAST(schema_id AS nvarchar(20)), CAST(name AS nvarchar(128)), N'schema', N'' FROM sys.schemas WHERE schema_id>@P1 ORDER BY schema_id",vec![SqlType::Int(Some(nonnegative(*after)?))]),
            Self::Objects {schema_id,after} => ("SELECT TOP(101) CAST(object_id AS nvarchar(20)), CAST(name AS nvarchar(128)), CAST(type_desc AS nvarchar(60)), N'' FROM sys.objects WHERE schema_id=@P1 AND object_id>@P2 AND type IN ('U','V') AND is_ms_shipped=0 ORDER BY object_id",vec![SqlType::Int(Some(nonnegative(*schema_id)?)),SqlType::Int(Some(nonnegative(*after)?))]),
            Self::Columns {object_id,after} => ("SELECT TOP(101) CAST(c.column_id AS nvarchar(20)), CAST(c.name AS nvarchar(128)), CAST(t.name AS nvarchar(128)), CAST(CONCAT('length=',c.max_length,' precision=',c.precision,' scale=',c.scale,' nullable=',c.is_nullable,' generated=',c.is_computed) AS nvarchar(256)) FROM sys.columns c JOIN sys.types t ON c.user_type_id=t.user_type_id WHERE c.object_id=@P1 AND c.column_id>@P2 ORDER BY c.column_id",vec![SqlType::Int(Some(nonnegative(*object_id)?)),SqlType::Int(Some(nonnegative(*after)?))]),
            Self::Indexes {object_id,after} => ("SELECT TOP(101) CAST(index_id AS nvarchar(20)), CAST(COALESCE(name,N'(heap)') AS nvarchar(128)), CAST(type_desc AS nvarchar(60)), CAST(CONCAT('unique=',is_unique,' primary=',is_primary_key) AS nvarchar(256)) FROM sys.indexes WHERE object_id=@P1 AND index_id>@P2 ORDER BY index_id",vec![SqlType::Int(Some(nonnegative(*object_id)?)),SqlType::Int(Some(nonnegative(*after)?))]),
        };
        let parameters = values
            .into_iter()
            .enumerate()
            .map(|(index, value)| {
                RpcParameter::new(Some(format!("@P{}", index + 1)), StatusFlags::NONE, value)
            })
            .collect();
        Ok((sql.into(), parameters))
    }
}
fn nonnegative(value: i32) -> Result<i32, E> {
    if value < 0 {
        Err(E::InvalidParameter)
    } else {
        Ok(value)
    }
}
pub(super) fn completion_cursor(after: &str) -> Result<(i32, i32), E> {
    let (object, column) = after.split_once(':').ok_or(E::InvalidParameter)?;
    let parse = |text: &str| nonnegative(text.parse().map_err(|_| E::InvalidParameter)?);
    Ok((parse(object)?, parse(column)?))
}
#[derive(Clone, Serialize, Deserialize)]
pub struct MetadataItem {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub detail: String,
}
#[derive(Serialize)]
pub struct MetadataPage {
    pub items: Vec<MetadataItem>,
    pub next: Option<String>,
}
async fn read_metadata(
    client: &mut TdsClient,
    sql: String,
    parameters: Vec<RpcParameter>,
    page_size: usize,
) -> Result<MetadataPage, E> {
    let mut result = client
        .execute_sp_executesql(sql, parameters, ExecuteOptions::new().timeout_secs(10))
        .await
        .map_err(classify)?;
    let mut items = vec![];
    loop {
        match result {
            StatementResult::Rows => {
                while let Some(row) = client.next_row().await.map_err(classify)? {
                    if items.len() > page_size || row.len() != 4 {
                        return Err(E::LimitReached);
                    }
                    let mut fields = Vec::new();
                    for value in row {
                        let ColumnValues::String(value) = value else {
                            return Err(E::DataConversion);
                        };
                        let value = value.to_string();
                        if value.len() > 2048 {
                            return Err(E::LimitReached);
                        }
                        fields.push(value);
                    }
                    items.push(MetadataItem {
                        id: fields[0].clone(),
                        name: fields[1].clone(),
                        kind: fields[2].clone(),
                        detail: fields[3].clone(),
                    });
                }
            }
            StatementResult::End => break,
            _ => {}
        }
        client.take_info_messages();
        result = client.advance().await.map_err(classify)?;
    }
    client.take_info_messages();
    client.close_query().await.map_err(classify)?;
    MetadataPage::from_rows(items.into_iter().map(Ok), page_size)
}

impl MetadataPage {
    pub(super) fn from_rows(
        rows: impl IntoIterator<Item = Result<MetadataItem, E>>,
        limit: usize,
    ) -> Result<Self, E> {
        let mut items: Vec<MetadataItem> = Vec::new();
        let budget = if limit > 100 { 1 << 20 } else { 256 << 10 };
        // Include the JSON envelope, separators, and room for the last row's
        // continuation cursor even when the byte budget cuts a page short.
        let mut bytes = br#"{"items":[],"next":null}"#.len();
        for row in rows {
            let item = row?;
            if [&item.name, &item.kind, &item.detail, &item.id]
                .iter()
                .any(|field| field.len() > 2048)
            {
                return Err(E::LimitReached);
            }
            bytes += collab_database::encoded_size(&item, budget)? + 1;
            let cursor_bytes = collab_database::encoded_size(&item.id, budget)?;
            if items.len() == limit || bytes + cursor_bytes > budget {
                let next = items.last().map(|item| item.id.clone());
                return Ok(Self { items, next });
            }
            items.push(item);
        }
        Ok(Self { items, next: None })
    }
}
