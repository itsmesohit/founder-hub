FROM debian:trixie-slim
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install --no-install-recommends -y \
    bash coreutils ca-certificates curl python3 python3-venv nodejs npm git jq \
    xvfb x11-utils xdotool openbox xterm scrot fonts-dejavu-core firefox-esr \
    mousepad unzip zip poppler-utils dbus-x11 tini \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd -g 10001 agent && useradd -m -u 10001 -g agent -s /bin/bash agent
ENV HOME=/home/agent DISPLAY=:99 LANG=C.UTF-8 XDG_RUNTIME_DIR=/tmp/runtime-agent
WORKDIR /home/agent
USER 10001:10001
ENTRYPOINT ["/usr/bin/tini","--"]
CMD ["/bin/bash","-ec","umask 077; mkdir -p /tmp/runtime-agent input; chmod 700 /tmp/runtime-agent; Xvfb :99 -nolisten tcp -screen 0 1280x800x24 -ac >/tmp/x.log 2>&1 & for i in {1..60}; do xdpyinfo >/dev/null 2>&1 && break; sleep .1; done; xdpyinfo >/dev/null; openbox >/tmp/wm.log 2>&1 & xterm -geometry 110x30+32+30 >/tmp/xterm.log 2>&1 & touch /tmp/ready; exec sleep 360"]
