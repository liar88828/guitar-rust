<p align="center"><a href="https://laravel.com" target="_blank"><img src="https://raw.githubusercontent.com/laravel/art/master/logo-lockup/5%20SVG/2%20CMYK/1%20Full%20Color/laravel-logolockup-cmyk-red.svg" width="400" alt="Laravel Logo"></a></p>

## 3D Guitar Studio (Development)

Full-stack **Neural Fretboard 3D Guitar Studio** built with Laravel for Rust, Inertia v3, React 19, TypeScript, Tailwind CSS v4, Three.js, and Web Audio.

```powershell
# Start Rust server, queue worker, and Vite dev server together
npm run dev

# Run backend & frontend checks
cargo test
npm run check
npm run types:check
```

## Building & Testing the Single Binary

Release builds embed `public/` and `resources/views/` (plus all `database/migrations/`) directly into `target\release\guitar-rust.exe` (`build.rs` + `src/standalone.rs`). Your SQLite database is created next to the binary at runtime and is not baked into the `.exe`.

1. Build the frontend assets first, then compile the release binary (without running it):

```powershell
npm run build
cargo build --release
```

2. Test the standalone binary locally in a clean folder (outside the project directory):

```powershell
mkdir C:\temp\guitar-test
copy target\release\guitar-rust.exe C:\temp\guitar-test\
cd C:\temp\guitar-test
.\guitar-rust.exe
```

When launched with no arguments outside a built project folder, the binary automatically:
- Unpacks `public/` and `resources/views/` next to the executable
- Creates `storage/` directories
- Generates a default `.env` (SQLite at `storage/app/database.sqlite`, `APP_ENV=production`, `127.0.0.1:8000`, and Reverb defaults on `127.0.0.1:8080`)
- Checks `migrate:status` and runs `migrate --force` only if there are pending migrations
- Starts the HTTP server (`http://127.0.0.1:8000`, health check at `/up`) together with:
  - `queue:work` (auto-restarted every 2s if it crashes)
  - `reverb:start` when `REVERB_APP_ID` / `REVERB_APP_KEY` / `REVERB_APP_SECRET` are set (auto-restarted every 2s if it crashes)
  - `schedule:run` loop every 60s
- Press `Ctrl+C` in the terminal to stop the server and all background workers cleanly.

> If you run `target\release\guitar-rust.exe` from inside the project directory where `public/build/manifest.json` already exists, it serves from disk instead of unpacking.

3. Check `.env`, migrations, queue, schedule, and reverb manually from a terminal:

```powershell
.\guitar-rust.exe check:env             # check .env path and required/optional variables
.\guitar-rust.exe migrate:status        # list all embedded migrations and status
.\guitar-rust.exe check:run             # test queue, schedule, and reverb together
.\guitar-rust.exe check:run --queue     # test dispatching HelloQueueJob
.\guitar-rust.exe check:run --schedule  # test running schedule:run
.\guitar-rust.exe check:run --reverb    # test dispatching HelloReverb
.\guitar-rust.exe hello:demo            # dispatch hello from queue + hello from reverb
.\guitar-rust.exe --help                # list all commands
```

While the server is running, you can also trigger `HelloQueueJob` and `HelloReverb` over HTTP:

```powershell
curl.exe -X POST http://127.0.0.1:8000/api/hello
```

## Deploying

1. Build on the target OS/architecture (`npm run build && cargo build --release`).
2. Copy the binary (`guitar-rust` / `guitar-rust.exe`) to its own directory on the server and run it once to unpack files, create `.env`, and run SQLite migrations.
3. Generate a production `APP_KEY`:

```sh
./guitar-rust key:generate --force
```

4. Update `.env` next to the binary for your domain/network:

```ini
APP_URL=https://yourdomain.com
SERVER_HOST=0.0.0.0
SERVER_PORT=8000
```

*(If running behind Nginx, Caddy, or Cloudflare, keep `SERVER_HOST=127.0.0.1` and reverse-proxy to port `8000`.)*

5. Run the binary under a process manager (`systemd`, NSSM, or Windows Service) with the working directory set to the folder containing the binary and `.env`.

## About Laravel

Laravel for Rust is a full-stack web framework built for ambitious applications. We believe building software should be a productive, rewarding experience from day one. Laravel gives you everything you need out of the box by handling the foundational pieces of modern web development, such as:

- [Simple, fast routing engine](https://laravel.com/rust/docs/routing).
- Modern frontends in React or Vue with [Inertia](https://laravel.com/rust/docs/inertia).
- Expressive [request validation](https://laravel.com/rust/docs/validation).
- Multiple back-ends for [session](https://laravel.com/rust/docs/session) and [cache](https://laravel.com/rust/docs/cache) storage.
- Expressive, intuitive [database ORM](https://laravel.com/rust/docs/models).
- Database agnostic [schema migrations](https://laravel.com/rust/docs/migrations).
- [Robust background job processing](https://laravel.com/rust/docs/queues).
- [Concurrent task management](https://laravel.com/rust/docs/tasks).
- [Durable, fault-tolerant workflows](https://laravel.com/rust/docs/workflows).
- [Real-time event broadcasting](https://laravel.com/rust/docs/broadcasting).

Laravel is accessible, powerful, and provides tools required for large, robust applications.

## Learning Laravel

Laravel for Rust has extensive and thorough [documentation](https://laravel.com/rust/docs), making it a breeze to get started with the framework. If you're new to Laravel for Rust, start with the [installation guide](https://laravel.com/rust/docs/installation).

## Contributing

We welcome bug reports and feature ideas as [issues](https://github.com/laravel/rust/issues). This repository doesn't accept pull requests from outside contributors. Instead, once the Laravel team approves an issue, an agent makes the change and opens the pull request. To learn what makes a good issue and what happens after you open one, check out the [contribution guide](CONTRIBUTING.md).

## Code of Conduct

In order to ensure that the Laravel community is welcoming to all, please review and abide by the [Code of Conduct](https://laravel.com/docs/contributions#code-of-conduct).

## Security Vulnerabilities

Please review [our security policy](https://github.com/laravel/rust/security/policy) on how to report security vulnerabilities.

## License

Laravel for Rust is open-sourced software licensed under the [MIT license](https://opensource.org/licenses/MIT).
