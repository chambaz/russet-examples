fn main() -> std::process::ExitCode {
    if std::env::args().nth(1).as_deref() == Some("serve-kitchen") {
        return match serve() {
            Ok(()) => std::process::ExitCode::SUCCESS,
            Err(e) => {
                eprintln!("Mise startup failed: {e}");
                std::process::ExitCode::FAILURE
            }
        };
    }
    app::configure().run()
}

#[tokio::main]
async fn serve() -> Result<(), Box<dyn std::error::Error>> {
    use axum::{
        Router,
        http::{HeaderValue, header},
        middleware,
    };
    use tower_http::services::{ServeDir, ServeFile};
    let db = sqlx::PgPool::connect(&std::env::var("DATABASE_URL")?).await?;
    sqlx::raw_sql(include_str!("schema.sql"))
        .execute(&db)
        .await?;
    let app = app::configure()
        .with_services(move |s| {
            s.instance(db);
        })
        .create();
    app.boot().await.map_err(|e| e.to_string())?;
    let private = app.into_router().layer(middleware::map_response(
        |mut res: axum::response::Response| async move {
            res.headers_mut().insert(
                header::CACHE_CONTROL,
                HeaderValue::from_static("private, no-store"),
            );
            res.headers_mut()
                .insert("x-robots-tag", HeaderValue::from_static("noindex"));
            res
        },
    ));
    let files = ServeDir::new("_site").not_found_service(ServeFile::new("_site/404.html"));
    let router = Router::new()
        .route(
            "/kitchen/",
            axum::routing::get(|uri: axum::http::Uri| async move {
                let query = uri.query().map(|q| format!("?{q}")).unwrap_or_default();
                axum::response::Redirect::temporary(&format!("/kitchen{query}"))
            }),
        )
        .route("/kitchen", axum::routing::get_service(private.clone()))
        .route("/kitchen/api", axum::routing::post_service(private))
        .route(
            "/.russet-manifest.json",
            axum::routing::get(|| async { axum::http::StatusCode::NOT_FOUND }),
        )
        .fallback_service(files)
        .layer(middleware::from_fn(redirect_legacy));
    let port = std::env::var("PORT").unwrap_or_else(|_| "8080".into());
    let listener = tokio::net::TcpListener::bind(format!("0.0.0.0:{port}")).await?;
    axum::serve(listener, router).await?;
    Ok(())
}

async fn redirect_legacy(
    request: axum::extract::Request,
    next: axum::middleware::Next,
) -> axum::response::Response {
    use axum::response::{IntoResponse, Redirect};
    if request.method().is_safe()
        && request
            .headers()
            .get(axum::http::header::HOST)
            .is_some_and(|host| host == "mise-production-8f13634b.up.railway.app")
    {
        let path = request.uri().path_and_query().map_or("/", |p| p.as_str());
        return Redirect::permanent(&format!("https://mise.russet.site{path}")).into_response();
    }
    next.run(request).await
}
