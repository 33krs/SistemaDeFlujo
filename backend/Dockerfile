FROM node:22-alpine
# Prisma's query engine needs OpenSSL.
RUN apk add --no-cache openssl
WORKDIR /app
COPY package*.json ./
COPY prisma ./prisma
RUN npm ci
COPY . .
RUN npx prisma generate && npm run build
EXPOSE 3000
CMD ["sh", "docker-entrypoint.sh"]
