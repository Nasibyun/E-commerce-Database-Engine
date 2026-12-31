FROM node:24-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY index.html tsconfig.json ./
COPY public public
COPY src src
RUN VITE_ENGINE=postgres npm run build

FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY server.py .
COPY src/catalog.json src/catalog.json
COPY --from=build /app/dist dist
USER 10001
CMD ["uvicorn","server:app","--host","0.0.0.0","--port","8000","--workers","1"]
