FROM denoland/deno:debian-2.1.2

ENV DEBIAN_FRONTEND=noninteractive
ENV TZ=Etc/UTC

# Install Chromium and fonts
RUN apt-get update && apt-get install -y \
    chromium \
    fonts-noto-cjk \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Set working directory
WORKDIR /app

# Copy source files
COPY src/ ./src/
COPY deno.json ./

# Cache dependencies
RUN deno cache src/main.ts

# Set default environment
ENV CHROMIUM_PATH="/usr/bin/chromium"
ENV KEEP_BROWSER_OPEN=true
ENV PORT=10000

# Expose default port
EXPOSE 10000

# Run the application
CMD ["deno", "run", "--allow-net", "--allow-env", "--allow-read", "--allow-run", "--allow-sys", "--allow-write", "--allow-ffi", "src/main.ts"]

