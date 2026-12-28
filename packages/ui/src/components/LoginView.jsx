import React, { useState } from "react";
import { motion } from "motion/react";
import { CheckCircle2, ShieldCheck, TrendingUp } from "lucide-react";
import { EASE_OUT } from "./MotionPrimitives.jsx";
import { IconBkMark, IconEye, IconEyeOff, IconMoon, IconSun } from "./Icons.jsx";

export function LoginView({
  dataSource,
  onAuthenticated,
  onStartDemo,
  loading,
  error,
  effectiveScheme = "light",
  onToggleScheme,
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const isExtension = dataSource.mode === "extension";

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!dataSource.login) return;
    await onAuthenticated(() => dataSource.login(username, password));
  };

  const themeBtn = onToggleScheme ? (
    <button
      type="button"
      className="icon-btn login-theme-btn"
      title={effectiveScheme === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
      aria-label={effectiveScheme === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
      onClick={onToggleScheme}
    >
      {effectiveScheme === "dark" ? <IconSun size={16} /> : <IconMoon size={16} />}
    </button>
  ) : null;

  if (isExtension) {
    return (
      <main className="login-shell">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, ease: EASE_OUT }}
          style={{ inlineSize: "min(410px, 100%)" }}
        >
          <section className="login-card">
            {themeBtn}
            <div className="login-head">
              <div className="row" style={{ gap: "0.6rem" }}>
                <IconBkMark size={38} />
                <span className="glass-badge">Extension</span>
              </div>
              <h1>BK Score</h1>
              <p className="login-desc">
                Tự động lấy điểm từ trang MyBK bạn đang mở. Không cần nhập mật khẩu.
              </p>
            </div>
            {error && (
              <div className="notice notice-danger" role="alert">
                {error}
              </div>
            )}
            <div className="stack" style={{ gap: "0.55rem" }}>
              <motion.button
                type="button"
                className="btn btn-primary btn-lg"
                whileTap={{ scale: 0.98 }}
                onClick={() => dataSource.openMyBkLogin?.()}
              >
                Mở MyBK để đăng nhập
              </motion.button>
              <motion.button
                type="button"
                className="btn"
                whileTap={{ scale: 0.98 }}
                disabled={loading}
                onClick={() => onAuthenticated(() => dataSource.refresh())}
              >
                {loading ? "Đang tải..." : "Thử lại"}
              </motion.button>
              {onStartDemo && (
                <motion.button
                  type="button"
                  className="btn btn-quiet"
                  whileTap={{ scale: 0.98 }}
                  onClick={onStartDemo}
                >
                  Xem thử với dữ liệu mẫu
                </motion.button>
              )}
            </div>
          </section>
        </motion.div>
      </main>
    );
  }

  return (
    <main className="login-shell">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: EASE_OUT }}
        style={{ inlineSize: "min(880px, 100%)" }}
      >
        <div className="login-split">
          <aside className="login-brand-panel">
            <div className="login-brand-mark">
              <IconBkMark size={36} />
              <span>BK Score</span>
            </div>
            <h2 className="login-brand-title">Điểm số chính xác, lộ trình tốt nghiệp rõ ràng.</h2>
            <p className="login-brand-sub">
              Công cụ dành cho sinh viên ĐHBK TP.HCM — tính GPA chuẩn 0.01 và dự đoán xếp loại sát thực tế.
            </p>
            <ul className="login-highlights">
              <li>
                <TrendingUp size={16} strokeWidth={1.9} aria-hidden="true" />
                <span>Tính GPA 4 chữ số &amp; dự đoán xếp loại theo quy chế mới nhất của trường</span>
              </li>
              <li>
                <CheckCircle2 size={16} strokeWidth={1.9} aria-hidden="true" />
                <span>Thử điểm &amp; tự động điền môn theo chương trình đào tạo ngành bạn</span>
              </li>
              <li>
                <ShieldCheck size={16} strokeWidth={1.9} aria-hidden="true" />
                <span>Mã nguồn mở trên GitHub · Không lưu mật khẩu</span>
              </li>
            </ul>
          </aside>

          <section className="login-form-panel">
            {themeBtn}
            <div className="login-head">
              <h1>Đăng nhập MyBK</h1>
              <p className="login-desc">
                Dùng tài khoản BKNetID hoặc email sinh viên của trường.
              </p>
            </div>

            {error && (
              <div className="notice notice-danger" role="alert">
                {error}
              </div>
            )}

            <form className="stack" onSubmit={handleSubmit}>
              <div className="field">
                <label htmlFor="bknetid">BKNetID</label>
                <input
                  id="bknetid"
                  name="username"
                  type="text"
                  className="input"
                  placeholder="BKNetID"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  spellCheck={false}
                  autoCorrect="off"
                  autoCapitalize="none"
                  enterKeyHint="next"
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="password">Mật khẩu</label>
                <div className="password-wrap">
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    className="input"
                    placeholder="Nhập mật khẩu tài khoản MyBK"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    enterKeyHint="done"
                    required
                  />
                  <button
                    type="button"
                    className="icon-btn password-toggle"
                    aria-label={showPassword ? "Ẩn ký tự" : "Hiện ký tự"}
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? <IconEyeOff size={16} /> : <IconEye size={16} />}
                  </button>
                </div>
              </div>

              <motion.button
                type="submit"
                className="btn btn-primary btn-lg"
                whileTap={{ scale: 0.98 }}
                disabled={loading}
              >
                {loading ? "Đang đăng nhập..." : "Đăng nhập MyBK"}
              </motion.button>
              {onStartDemo && (
                <motion.button
                  type="button"
                  className="btn"
                  whileTap={{ scale: 0.98 }}
                  onClick={onStartDemo}
                >
                  Xem thử với dữ liệu mẫu
                </motion.button>
              )}
            </form>

            <p className="login-foot">
              Mã nguồn mở tại{" "}
              <a
                href="https://github.com/LMKgaming/BK_Score_Checking"
                target="_blank"
                rel="noreferrer"
              >
                GitHub
              </a>
              {" · "}Không lưu mật khẩu, chỉ dùng tạm thời để xác thực với MyBK.
            </p>
          </section>
        </div>
      </motion.div>
    </main>
  );
}
