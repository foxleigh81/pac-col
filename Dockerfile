FROM nginx:alpine

# Serve the static game files. Normalize permissions so nginx (non-root) can
# read files whose host permissions were owner-only.
COPY src/ /usr/share/nginx/html/
COPY nginx.conf /etc/nginx/conf.d/default.conf
RUN find /usr/share/nginx/html -type d -exec chmod 755 {} \; \
 && find /usr/share/nginx/html -type f -exec chmod 644 {} \;

EXPOSE 80
