# syntax=docker/dockerfile:1.4
FROM node:26-trixie-slim AS base

# Python 3.13 via apt — pythonia spawns `python3` from PATH
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-pip \
    ca-certificates \
    openssl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# --- Builder ---
FROM base AS builder
# toolchain for node-gyp fallback if a native addon lacks a Node 26 prebuild
RUN apt-get update && apt-get install -y --no-install-recommends build-essential \
    && rm -rf /var/lib/apt/lists/*
RUN npm install -g turbo@2.11.14 pnpm@12.28.0
COPY turbo.json pnpm-workspace.yaml package.json pnpm-lock.yaml .npmrc ./
COPY . .
ENV TURBO_TELEMETRY=0
RUN turbo prune --scope=@slipstream/ws-server --docker

# --- Installer ---
FROM builder AS installer

ARG MOTION_PLUS_TOKEN
ENV MOTION_PLUS_TOKEN=$MOTION_PLUS_TOKEN

# cp pruned pnpm files and sources
COPY --from=builder /app/out/json/ ./
COPY --from=builder /app/.npmrc ./

RUN --mount=type=cache,id=pnpm-store,target=/root/.pnpm-store \
    --mount=type=cache,id=pnpm-registry,target=/root/.npm \
    pnpm install --no-frozen-lockfile

COPY --from=builder /app/out/full/ ./
RUN pnpm build:ws-server

# --- Runner ---
FROM base AS runner

# fonts for docx2pdf, which ships none. Free stand-ins at the same widths for the
# faces Word documents ask for: Liberation (Arial, Times New Roman, Courier New),
# Carlito (Calibri), Caladea (Cambria); Noto for other scripts and symbols, with
# its Chinese, Japanese and Korean faces, which Debian packages on their own
RUN apt-get update && apt-get install -y --no-install-recommends \
    fonts-liberation \
    fonts-crosextra-carlito \
    fonts-crosextra-caladea \
    fonts-noto-core \
    fonts-noto-cjk \
    && rm -rf /var/lib/apt/lists/*

# Microsoft's core fonts (Times New Roman, Arial, Courier New and the rest), which the
# converter uses by name. Debian keeps the installer in contrib: it downloads the original
# packages while the image builds, and the licence is accepted here. The last line fails
# the build if that download did not land
RUN sed -i 's/^Components: main$/Components: main contrib/' /etc/apt/sources.list.d/debian.sources \
    && echo "ttf-mscorefonts-installer msttcorefonts/accepted-mscorefonts-eula select true" | debconf-set-selections \
    && apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends ttf-mscorefonts-installer \
    && rm -rf /var/lib/apt/lists/* \
    && test -f /usr/share/fonts/truetype/msttcorefonts/Times_New_Roman.ttf

# fonts that are not committed (Wingdings, for Word's bullets). apps/ws-server/private is
# ignored by git, so the build fails on a machine that does not have the folder
COPY apps/ws-server/private/fonts/ /usr/local/share/fonts/private/

RUN groupadd --system --gid 1001 wsserver && \
    useradd --system --uid 1001 --gid wsserver --create-home wsserver

# install Python packages (--break-system-packages: trixie's apt Python is PEP 668 externally-managed)
RUN python3 -m pip install --no-cache-dir --break-system-packages xai-sdk==1.4.0 voyageai==0.3.7

WORKDIR /app
COPY --from=installer --chown=1001:1001 /app .

USER wsserver
EXPOSE 4000
ENV NODE_ENV=production
ENV PYTHONUNBUFFERED=1

CMD ["node", "apps/ws-server/dist/index.js"]
