FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY onw_relay ./onw_relay

RUN useradd --system --uid 10001 relay && mkdir /data && chown relay /data
USER relay
VOLUME /data
ENV RELAY_DB_PATH=/data/relay.db
EXPOSE 8080

# Access logging is off on purpose: the relay keeps no request log.
CMD ["uvicorn", "onw_relay.main:create_app_from_env", "--factory", "--host", "0.0.0.0", "--port", "8080", "--no-access-log"]
