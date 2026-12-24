# One static binary with the web app inside it, and nothing else. See server/README.md.
FROM node:22-slim AS app
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

FROM rust:1-alpine AS build
RUN apk add --no-cache musl-dev && mkdir /data
WORKDIR /server
COPY server ./
COPY --from=app /app/dist /dist
RUN SPKLO_DIST=/dist cargo build --release --locked --bin spklo

FROM scratch
COPY --from=build --chown=1000:1000 /data /data
COPY --from=build /server/target/release/spklo /spklo
# What box shows while the site is not up. box.py copies it out of the image.
COPY server/down.html /down.html
USER 1000:1000
VOLUME /data
EXPOSE 8080
CMD ["/spklo"]
