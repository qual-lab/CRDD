FROM python@sha256:d67a7b66b989ad6b6d6b10d428dcc5e0bfc3e5f88906e67d490c4d3daac57047

COPY --chown=0:0 --chmod=0555 claude /opt/crdd/providers/claude/2.1.332/claude
COPY --chown=0:0 --chmod=0555 bwrap /opt/crdd/sandbox/bwrap
COPY --chown=0:0 --chmod=0555 claude-bash-isolation-shell.sh /opt/crdd/sandbox/claude-shell
COPY --chown=0:0 --chmod=0444 claude-managed-settings.json /etc/claude-code/managed-settings.json
COPY --chown=0:0 --chmod=0444 claude-task-settings.json /etc/crdd/claude-task-settings.json
COPY --chown=0:0 --chmod=0444 claude-bash-isolation-hook.py /etc/crdd/claude-bash-isolation-hook.py
RUN chmod 0555 /etc/claude-code /etc/crdd /opt/crdd/sandbox

WORKDIR /work
USER 65534:65534
ENTRYPOINT ["/opt/crdd/providers/claude/2.1.332/claude"]
