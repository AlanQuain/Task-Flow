from email.message import EmailMessage
from html import escape
import smtplib
import ssl

from . import config


def _timeout_seconds() -> float | None:
    values = [config.MAIL_TIMEOUT, config.MAIL_CONNECTION_TIMEOUT]
    values = [v for v in values if v > 0]
    if not values:
        return None
    return max(values) / 1000


def send_password_reset_email(to_email: str, reset_url: str) -> None:
    if not config.MAIL_ENABLED:
        raise RuntimeError("邮件服务未启用")
    if not config.MAIL_HOST or not config.MAIL_FROM:
        raise RuntimeError("邮件服务配置不完整")

    msg = EmailMessage()
    app_name = config.APP_NAME
    safe_app_name = escape(app_name)
    msg["Subject"] = f"{app_name} 密码重置"
    msg["From"] = config.MAIL_FROM
    msg["To"] = to_email
    expire_minutes = config.PASSWORD_RESET_EXPIRE_MINUTES
    msg.set_content(
        "\n".join(
            [
                f"{app_name} 密码重置",
                "",
                f"你正在重置 {app_name} 账号密码。请打开下面的链接设置新密码：",
                reset_url,
                "",
                f"链接有效期为 {expire_minutes} 分钟。若非本人操作，请忽略本邮件。",
            ]
        )
    )
    safe_url = escape(reset_url, quote=True)
    msg.add_alternative(
        f"""\
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{safe_app_name} 密码重置</title>
  </head>
  <body style="margin:0;padding:0;background:#f3f4f6;color:#111827;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,'Noto Sans SC','Microsoft YaHei',sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f4f6;padding:32px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
            <tr>
              <td style="padding:24px 28px;background:#111827;color:#ffffff;">
                <div style="font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#9ca3af;">{safe_app_name}</div>
                <div style="margin-top:8px;font-size:24px;font-weight:700;line-height:1.3;">密码重置</div>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <p style="margin:0 0 16px;font-size:15px;line-height:1.8;color:#374151;">你正在重置 {safe_app_name} 账号密码。点击下面按钮设置新密码：</p>
                <p style="margin:28px 0;text-align:center;">
                  <a href="{safe_url}" style="display:inline-block;padding:12px 22px;border-radius:8px;background:#2563eb;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;">设置新密码</a>
                </p>
                <p style="margin:0 0 16px;font-size:14px;line-height:1.8;color:#6b7280;">链接有效期为 <strong style="color:#111827;">{expire_minutes} 分钟</strong>。如果不是你本人操作，可以忽略这封邮件。</p>
                <div style="margin-top:22px;padding:14px 16px;border-radius:8px;background:#f9fafb;border:1px solid #e5e7eb;">
                  <div style="font-size:13px;color:#6b7280;margin-bottom:8px;">按钮无法打开时，请复制以下链接到浏览器：</div>
                  <a href="{safe_url}" style="font-size:13px;line-height:1.6;color:#2563eb;word-break:break-all;text-decoration:none;">{safe_url}</a>
                </div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
""",
        subtype="html",
    )

    timeout = _timeout_seconds()
    if config.MAIL_SSL_ENABLE:
        smtp = smtplib.SMTP_SSL(
            config.MAIL_HOST,
            config.MAIL_PORT,
            timeout=timeout,
            context=ssl.create_default_context(),
        )
    else:
        smtp = smtplib.SMTP(config.MAIL_HOST, config.MAIL_PORT, timeout=timeout)

    with smtp:
        if config.MAIL_STARTTLS_ENABLE and not config.MAIL_SSL_ENABLE:
            smtp.starttls(context=ssl.create_default_context())
        if config.MAIL_AUTH:
            smtp.login(config.MAIL_USER, config.MAIL_PASS)
        smtp.send_message(msg)
