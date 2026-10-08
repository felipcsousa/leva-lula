# Leva Lula — imagem de produção (GuaraCloud ou qualquer host com Docker)
FROM python:3.12-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY servidor.py ./
COPY site/ ./site/
COPY dados_api/ ./dados_api/

EXPOSE 8000
CMD ["python", "servidor.py"]
