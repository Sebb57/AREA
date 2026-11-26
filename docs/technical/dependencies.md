# Dependencies

This page lists what you need on your machine to work on AREA, and how to install it on Linux, macOS and Windows.

The product is built and run with Docker Compose, so the only thing you strictly need to _run_ AREA is Docker. The rest is for _developing_ it (running the code outside containers, getting editor autocompletion, running tests and linters, etc.).

**Contents:**

- [List and role](#list-and-role)
- [Check what you have](#check-what-you-have)
- [How to install](#how-to-install)
- [Troubleshooting](#troubleshooting)

---

## List and role

| Tool                       | Version       | Needed to       | Role                                                                                                             |
| -------------------------- | ------------- | --------------- | ---------------------------------------------------------------------------------------------------------------- |
| Git                        | any recent    | develop         | Version control.                                                                                                 |
| Docker Engine              | 27 or newer   | run and develop | Builds and runs every part of the product: server, web client, database, Android APK build.                      |
| Docker Compose (v2 plugin) | 2.24 or newer | run and develop | Describes the whole stack in one file and starts it with one command (`docker compose`).                         |
| Node.js                    | 24 (LTS)      | develop         | JavaScript runtime for the NestJS server, the Vite web client and the Expo tooling. Expo needs it even with bun. |
| bun                        | 1.2 or newer  | develop         | The only package manager and script runner of the workspace. See [Tools](./tools.md#package-manager).            |

You do **not** need these on your machine:

- **PostgreSQL**: it runs in a container started by Docker Compose.
- **Android SDK / Android Studio**: the APK is built inside Docker. Android Studio is only useful if you want an emulator to test the mobile client.

See the [stack summary](./README.md#stack-at-a-glance) for the technologies themselves, and the [technology selection](./selection/README.md) for why we chose them.

---

## Check what you have

Run these in a terminal. Each should print a version and no error.

```bash
git --version
docker --version
docker compose version
docker run --rm hello-world
node --version
bun --version
```

If `docker run hello-world` fails with a permission error on Linux, see [Troubleshooting](#troubleshooting).

---

## How to install

### Linux

#### Git

Use your distribution's package manager:

| Distribution  | Command                |
| ------------- | ---------------------- |
| Ubuntu/Debian | `sudo apt install git` |
| Fedora        | `sudo dnf install git` |
| Arch          | `sudo pacman -S git`   |

#### Docker Engine and Compose

Install Docker Engine from Docker's own repository rather than your distribution's, which is often outdated. The Compose plugin comes with it.

| Distribution | Guide                                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------------------ |
| Ubuntu       | [docs.docker.com/engine/install/ubuntu](https://docs.docker.com/engine/install/ubuntu/)                |
| Debian       | [docs.docker.com/engine/install/debian](https://docs.docker.com/engine/install/debian/)                |
| Fedora       | [docs.docker.com/engine/install/fedora](https://docs.docker.com/engine/install/fedora/)                |
| Arch         | `sudo pacman -S docker docker-compose docker-buildx` ([wiki](https://wiki.archlinux.org/title/Docker)) |
| Other        | [docs.docker.com/engine/install](https://docs.docker.com/engine/install/)                              |

Then follow the [post-installation steps](https://docs.docker.com/engine/install/linux-postinstall/) so you can use Docker without `sudo`:

```bash
sudo systemctl enable --now docker
sudo usermod -aG docker "$USER"
# log out and back in (or reboot) for the group change to apply
```

#### Node.js

Use a version manager, so the project's Node version doesn't depend on your distribution. [fnm](https://github.com/Schniz/fnm) and [nvm](https://github.com/nvm-sh/nvm) both work:

```bash
# fnm
curl -fsSL https://fnm.vercel.app/install | bash
fnm install 24
fnm default 24

# or nvm
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/master/install.sh | bash
nvm install 24
nvm alias default 24
```

Restart your terminal after installing either one. Other options are on [nodejs.org/en/download](https://nodejs.org/en/download).

#### bun

```bash
curl -fsSL https://bun.com/install | bash
```

Restart your terminal, then check with `bun --version`. Details: [bun installation](https://bun.com/docs/installation).

### macOS

The easiest route is [Homebrew](https://brew.sh). Install it first if you don't have it.

| Tool             | Command or link                                                                      |
| ---------------- | ------------------------------------------------------------------------------------ |
| Git              | `xcode-select --install` (or `brew install git`)                                     |
| Docker + Compose | [Docker Desktop for Mac](https://docs.docker.com/desktop/setup/install/mac-install/) |
| Node.js          | `brew install fnm && fnm install 24 && fnm default 24`                               |
| bun              | `brew install oven-sh/bun/bun`                                                       |

Start Docker Desktop once after installing it: the `docker` command only works while it is running.

### Windows

Work inside **WSL 2** (Windows Subsystem for Linux). Our scripts are written for a Unix shell, and file watching and Docker volumes are much faster on the Linux file system.

1. Install WSL 2 with Ubuntu. In PowerShell as administrator:

   ```powershell
   wsl --install
   ```

   Reboot, then open "Ubuntu" from the Start menu and create your Linux user. Guide: [learn.microsoft.com/windows/wsl/install](https://learn.microsoft.com/en-us/windows/wsl/install).

2. Install [Docker Desktop for Windows](https://docs.docker.com/desktop/setup/install/windows-install/). In its settings, check that _Use the WSL 2 based engine_ is on, and enable your Ubuntu distribution under _Resources → WSL integration_.

3. Inside the Ubuntu terminal, install Git, Node.js and bun by following the [Linux](#linux) instructions above (skip the Docker part: Docker Desktop provides it).

4. Clone the repository **inside** the Linux file system (for example `~/AREA`), not under `/mnt/c/...`. Open it from VS Code with the [WSL extension](https://code.visualstudio.com/docs/remote/wsl).

If you really want to work outside WSL: Git from [git-scm.com](https://git-scm.com/download/win), Node from [nodejs.org](https://nodejs.org/en/download), bun with `powershell -c "irm bun.sh/install.ps1 | iex"`. Expect shell scripts not to work.

---

## Troubleshooting

| Symptom                                                          | Cause and fix                                                                                                        |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `permission denied while trying to connect to the Docker daemon` | Your user is not in the `docker` group, or you haven't logged out since adding it. See the Linux post-install steps. |
| `docker: 'compose' is not a docker command`                      | The Compose plugin is missing. Install `docker-compose-plugin` (apt/dnf) or `docker-compose` (Arch).                 |
| `Cannot connect to the Docker daemon` (macOS/Windows)            | Docker Desktop is not running. Start it and wait for the whale icon to settle.                                       |
| `node: command not found` after installing fnm/nvm               | Open a new terminal, or reload your shell config (`source ~/.bashrc`, `~/.zshrc`…).                                  |
| Wrong Node version                                               | Run `fnm use 24` / `nvm use 24`, and check you set it as default.                                                    |
| A port is already in use when starting the stack                 | Another program or an old container holds it. `docker ps` to find it, `docker compose down` to stop ours.            |
| Very slow installs or hot reload on Windows                      | The repository is under `/mnt/c`. Move it into the WSL home directory.                                               |
