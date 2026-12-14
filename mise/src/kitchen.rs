use axum::{
    Json,
    http::{HeaderMap, StatusCode, header},
    response::{IntoResponse, Response},
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use uuid::Uuid;

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "lowercase")]
pub enum Command {
    Create,
    Login {
        code: String,
    },
    Read,
    Logout,
    Save {
        session: String,
        version: i64,
        book: Book,
    },
    Delete {
        session: String,
    },
}

#[derive(Serialize, Deserialize)]
pub struct Book {
    recipes: Vec<Recipe>,
    checked: Vec<String>,
}

#[derive(Serialize, Deserialize)]
struct Recipe {
    title: String,
    method: String,
    ingredients: String,
    notes: String,
    collection: String,
    servings: u16,
    base: u16,
    days: Vec<String>,
}

fn secret() -> String {
    format!("{}{}", Uuid::new_v4().simple(), Uuid::new_v4().simple())
}
fn hash(value: &str) -> String {
    format!("{:x}", Sha256::digest(value))
}

pub async fn api(headers: HeaderMap, Json(command): Json<Command>) -> Response {
    let origin = laravel::config().app.url.trim_end_matches('/').to_string();
    if headers.get(header::ORIGIN).and_then(|v| v.to_str().ok()) != Some(&origin) {
        return StatusCode::FORBIDDEN.into_response();
    }
    match execute(headers, command, origin.starts_with("https://")).await {
        Ok(response) => response,
        Err(e) => {
            eprintln!("Kitchen request failed: {e}");
            StatusCode::SERVICE_UNAVAILABLE.into_response()
        }
    }
}

async fn execute(
    headers: HeaderMap,
    command: Command,
    secure: bool,
) -> Result<Response, Box<dyn std::error::Error + Send + Sync>> {
    let db = laravel::resolve::<sqlx::PgPool>().await?;
    let cookie = if secure { "__Host-mise" } else { "mise" };
    let reply = |body: Value, token: &str| {
        let age = if token.is_empty() { 0 } else { 604800 };
        let suffix = if secure { "; Secure" } else { "" };
        (
            [(
                header::SET_COOKIE,
                format!(
                    "{cookie}={token}; Path=/; HttpOnly; SameSite=Strict; Max-Age={age}{suffix}"
                ),
            )],
            Json(body),
        )
            .into_response()
    };
    let denied = || StatusCode::UNAUTHORIZED.into_response();
    if matches!(command, Command::Create | Command::Login { .. }) {
        let new = matches!(command, Command::Create);
        let code = if let Command::Login { code } = command {
            code
        } else {
            secret()
        };
        let owner = hash(&code);
        let token = secret();
        let mut tx = db.begin().await?;
        sqlx::query("DELETE FROM sessions WHERE expires<=now()")
            .execute(&mut *tx)
            .await?;
        if new {
            sqlx::query("INSERT INTO kitchens(owner) VALUES($1)")
                .bind(&owner)
                .execute(&mut *tx)
                .await?;
        }
        let result = sqlx::query(
            "INSERT INTO sessions(token,owner) SELECT $1,owner FROM kitchens WHERE owner=$2",
        )
        .bind(hash(&token))
        .bind(owner)
        .execute(&mut *tx)
        .await?;
        if result.rows_affected() == 0 {
            return Ok(denied());
        }
        tx.commit().await?;
        return Ok(reply(json!({"code":new.then_some(code)}), &token));
    }
    let Some(token) = headers
        .get(header::COOKIE)
        .and_then(|v| v.to_str().ok())
        .and_then(|s| {
            s.split(';')
                .filter_map(|p| p.trim().split_once('='))
                .find(|(k, _)| *k == cookie)
        })
    else {
        return Ok(denied());
    };
    let token = hash(token.1);
    let Some(owner) = sqlx::query_scalar::<_, String>(
        "SELECT owner FROM sessions WHERE token=$1 AND expires>now()",
    )
    .bind(&token)
    .fetch_optional(&*db)
    .await?
    else {
        return Ok(denied());
    };
    // A sign-in in another tab replaces the cookie, but not this tab's open form.
    if let Command::Save { session, .. } | Command::Delete { session } = &command
        && *session != hash(&token)
    {
        return Ok(StatusCode::CONFLICT.into_response());
    }
    match command {
        Command::Logout | Command::Delete { .. } => {
            if matches!(command, Command::Delete { .. }) {
                sqlx::query("DELETE FROM kitchens WHERE owner=$1")
                    .bind(owner)
                    .execute(&*db)
                    .await?;
            } else {
                sqlx::query("DELETE FROM sessions WHERE token=$1")
                    .bind(token)
                    .execute(&*db)
                    .await?;
            }
            Ok(reply(json!({}), ""))
        }
        Command::Save { book, version, .. } => {
            if book.recipes.iter().any(|r| {
                r.title.trim().is_empty()
                    || !(1..=100).contains(&r.servings)
                    || !(1..=100).contains(&r.base)
            }) || serde_json::to_vec(&book)?.len() > 256_000
            {
                return Ok(StatusCode::UNPROCESSABLE_ENTITY.into_response());
            }
            let result = sqlx::query(
                "UPDATE kitchens SET book=$1,version=version+1 WHERE owner=$2 AND version=$3",
            )
            .bind(sqlx::types::Json(book))
            .bind(owner)
            .bind(version)
            .execute(&*db)
            .await?;
            if result.rows_affected() == 0 {
                return Ok(StatusCode::CONFLICT.into_response());
            }
            Ok(Json(json!({"version":version+1})).into_response())
        }
        Command::Read => {
            let (version, book): (i64, Value) =
                sqlx::query_as("SELECT version,book FROM kitchens WHERE owner=$1")
                    .bind(owner)
                    .fetch_one(&*db)
                    .await?;
            Ok(Json(json!({"session":hash(&token),"version":version,"book":book})).into_response())
        }
        _ => unreachable!(),
    }
}
