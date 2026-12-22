FROM python:3.12-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends mupdf-tools qpdf file \
 && rm -rf /var/lib/apt/lists/* \
 && pip install --no-cache-dir pikepdf==9.* \
 && useradd -m -u 10001 sandbox
COPY analyse.py /opt/analyse.py
USER sandbox
ENTRYPOINT ["python", "/opt/analyse.py"]
