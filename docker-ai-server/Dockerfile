FROM node:22-alpine

ENV TZ=Europe/Istanbul
ENV NODE_ENV=production
ENV PORT=1890
ENV DATA_DIR=/app/data

WORKDIR /app
COPY transport.cjs weekly_sync.cjs train.cjs forecast.cjs server.cjs ./

RUN mkdir -p /app/data/weekly /app/data/csb /app/data/logs /app/data/models/history

EXPOSE 1890
CMD ["node", "server.cjs"]
