FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY src ./src
COPY models ./models
EXPOSE 8000
CMD ["python", "-m", "src.server"]
