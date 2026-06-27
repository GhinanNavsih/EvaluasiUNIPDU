import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { loginAdmin } from "../../services/authService";
import Swal from "sweetalert2";
import { FaUser, FaLock, FaEnvelope, FaSignInAlt, FaComments } from "react-icons/fa";
import "./Login.css";

export default function LoginAdmin() {
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();

    if (!username.trim() || !password) {
      Swal.fire({
        icon: "warning",
        title: "Perhatian",
        text: "Username dan Password wajib diisi!",
        confirmButtonColor: "#C82840",
      });
      return;
    }

    try {
      setLoading(true);

      const user = await loginAdmin(username, password);

      localStorage.setItem("adminUser", JSON.stringify(user));

      // SweetAlert2 success alert
      await Swal.fire({
        icon: "success",
        title: "Login Berhasil",
        text: `Selamat datang, ${user.nama || user.username || "Administrator"}!`,
        timer: 2000,
        showConfirmButton: false,
      });

      // Redirect to admin dashboard
      navigate("/admin/dashboard");
    } catch (error) {
      Swal.fire({
        icon: "error",
        title: "Login Gagal",
        text: error.message || "Terjadi kesalahan saat masuk.",
        confirmButtonColor: "#C82840",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-wrapper">
      {/* Left Panel: Info & Branding */}
      <div className="login-left-panel">
        <div className="login-left-overlay"></div>

        <div className="login-left-content">
          {/* Header Branding */}
          <div className="login-brand-section">
            <div className="login-brand-logo-container">
              <a href="http://pmb.unipdu.ac.id/" className="login-brand-uni-name">
                Unipdu Jombang
              </a>
            </div>
            <hr className="login-brand-divider" />
          </div>

          {/* Tagline & Information */}
          <div className="login-info-section">
            <h4 style={{ fontWeight: 700, marginBottom: "1rem", letterSpacing: "-0.5px" }}>
              Penerimaan Mahasiswa Baru
            </h4>
            <p className="login-tagline">
              Universitas Pesantren Tinggi Darul 'Ulum (Unipdu) Jombang menyelenggarakan pendidikan tinggi berkualitas yang memadukan keilmuan akademis dengan nilai-nilai luhur pesantren.
            </p>

            <div className="login-contact-list">
              <div className="login-contact-item">
                <span className="login-contact-icon">
                  <FaComments />
                </span>
                <span>Hubungi Kami: 0895804182000</span>
              </div>
              <div className="login-contact-item">
                <span className="login-contact-icon">
                  <FaEnvelope />
                </span>
                <span>pmb@unipdu.ac.id</span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="login-action-buttons">
            <Link to="/register" className="btn-premium-register">
              DAFTAR SEKARANG
            </Link>
            <a
              href="https://wa.me/62895804182000?text=Halo%20Admin%20PMB%20Unipdu,%20saya%20ingin%20bertanya"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-premium-admin"
            >
              Tanya Admin
            </a>
          </div>
        </div>
      </div>

      {/* Right Panel: Login Form Card */}
      <div className="login-right-panel">
        <div className="login-card">
          <div className="login-card-header">
            <div className="login-card-icon-wrapper">
              <FaUser />
            </div>
            <h3 className="login-card-title">Halaman Admin</h3>
            <p className="login-card-subtitle">Silakan masuk dengan akun Admin anda</p>
          </div>

          <form onSubmit={handleLogin}>
            {/* Input Username */}
            <div className="login-form-group">
              <label htmlFor="username" className="login-input-label">USERNAME</label>
              <div className="login-input-wrapper">
                <input
                  id="username"
                  type="text"
                  className="login-input-field"
                  placeholder="Masukkan Username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={loading}
                  autoFocus
                />
                <span className="login-input-icon">
                  <FaUser />
                </span>
              </div>
            </div>

            {/* Input Password */}
            <div className="login-form-group">
              <label htmlFor="password" className="login-input-label">PASSWORD</label>
              <div className="login-input-wrapper">
                <input
                  id="password"
                  type="password"
                  className="login-input-field"
                  placeholder="Masukkan Password Anda"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                />
                <span className="login-input-icon">
                  <FaLock />
                </span>
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              className="btn-premium-submit"
              disabled={loading}
            >
              {loading ? (
                <>
                  <span className="login-spinner"></span>
                  <span>Memproses...</span>
                </>
              ) : (
                <>
                  <FaSignInAlt />
                  <span>Masuk</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
