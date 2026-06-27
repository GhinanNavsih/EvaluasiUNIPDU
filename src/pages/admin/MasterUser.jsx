import { useEffect, useState } from "react";
import { collection, getDocs, addDoc, updateDoc, doc, query, where } from "firebase/firestore";

import { db } from "../../firebase/config";
import { hashPassword } from "../../utils/hash";
import Swal from "sweetalert2";

export default function MasterUser() {
  const currentUser = JSON.parse(localStorage.getItem("adminUser")) || {};
  const isSuperAdmin = Number(currentUser.levelid) === 0;

  const [users, setUsers] = useState([]);
  const [levels, setLevels] = useState([]);
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState({
    username: "",
    nama: "",
    email: "",
    telepon: "",
    levelid: "",
    password: "",
  });

  const loadUsers = async () => {
    try {
      const snapshot = await getDocs(collection(db, "users"));
      const result = snapshot.docs.map((item) => ({
        ...item.data(),
        id: item.id,
      }));
      setUsers(result);
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal memuat data user: " + error.message, "error");
    }
  };

  const loadLevels = async () => {
    try {
      const snapshot = await getDocs(collection(db, "level"));
      const result = snapshot.docs
        .map((item) => ({ ...item.data(), id: item.id }))
        .filter((l) => l.na !== "Y")
        .sort((a, b) => Number(a.urutan || 0) - Number(b.urutan || 0));
      setLevels(result);
    } catch (error) {
      console.error("Gagal memuat levels:", error);
    }
  };

  useEffect(() => {
    loadUsers();
    loadLevels();
  }, []);

  const getLevelName = (levelid) => {
    const found = levels.find((l) => String(l.levelid) === String(levelid));
    return found ? found.nama : `Level ${levelid}`;
  };

  const resetForm = () => {
    setForm({
      username: "",
      nama: "",
      email: "",
      telepon: "",
      levelid: "",
      password: "",
    });
    setEditId(null);
  };

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  };

  const handleAdd = async () => {
    try {
      const usernameInput = (form.username || "").trim();
      if (!usernameInput || !form.nama || !form.password) {
        Swal.fire("Peringatan", "Username, Nama, dan Password wajib diisi", "warning");
        return;
      }

      const q = query(collection(db, "users"), where("username", "==", usernameInput));
      const cekUser = await getDocs(q);

      if (!cekUser.empty) {
        Swal.fire("Peringatan", "Username sudah Terdaftar", "warning");
        return;
      }

      await addDoc(collection(db, "users"), {
        userId: Date.now(),
        kodeId: "SISFO",
        username: usernameInput,
        password: hashPassword(form.password),
        nama: form.nama,
        email: form.email,
        telepon: form.telepon,
        levelid: Number(form.levelid),
        aktif: true,
        publish: "Y",
        na: "N",
        role: Number(form.levelid) === 0 ? "admin" : "operator",
        mustChangePassword: true,
        createdAt: new Date(),
      });

      Swal.fire("Berhasil", "User berhasil ditambahkan", "success");

      setShowModal(false);
      resetForm();
      loadUsers();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", error.message, "error");
    }
  };

  const handleEdit = (user) => {
    setEditId(user.id);
    setForm({
      username: user.username || "",
      nama: user.nama || "",
      email: user.email || "",
      telepon: user.telepon || "",
      levelid: user.levelid !== undefined ? String(user.levelid) : "",
      password: "",
    });
    setShowModal(true);
  };

  const handleUpdate = async () => {
    try {
      const payload = {
        nama: form.nama,
        email: form.email,
        telepon: form.telepon,
      };

      if (isSuperAdmin) {
        payload.levelid = Number(form.levelid);
        payload.role = Number(form.levelid) === 0 ? "admin" : "operator";
      }

      if (form.password) {
        payload.password = hashPassword(form.password);
      }

      await updateDoc(doc(db, "users", editId), payload);

      Swal.fire("Berhasil", "User berhasil diupdate", "success");

      setShowModal(false);
      resetForm();
      loadUsers();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", error.message, "error");
    }
  };

  const toggleActive = async (id, currentNa) => {
    const newNa = currentNa === "Y" ? "N" : "Y";
    try {
      await updateDoc(doc(db, "users", id), {
        na: newNa,
        aktif: newNa === "N"
      });
      loadUsers();
      Swal.fire({
        title: "Berhasil",
        text: `Status berhasil diubah menjadi ${newNa === "Y" ? "Non Aktif" : "Aktif"}`,
        icon: "success",
        timer: 1500,
        showConfirmButton: false
      });
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal memperbarui status aktif: " + error.message, "error");
    }
  };

  const filteredUsers = users
    .filter((item) => {
      if (isSuperAdmin) return true;
      return item.username === currentUser.username;
    })
    .filter((item) =>
      item.username?.toLowerCase().includes(search.toLowerCase()) ||
      item.nama?.toLowerCase().includes(search.toLowerCase())
    );

  return (
      <div className="container-fluid">
        <h1 className="mb-4 fs-3">Manajemen User</h1>

        {showModal && (
          <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
            <div className="modal-dialog modal-lg modal-dialog-centered">
              <div className="modal-content border-0 shadow">
                <div className="modal-header admin-modal-header text-white">
                  <h5 className="modal-title">{editId ? "Edit User" : "Tambah User"}</h5>
                  <button type="button" className="btn-close btn-close-white" onClick={() => { setShowModal(false); resetForm(); }}></button>
                </div>
                <div className="modal-body">
                  <div className="row">
                    {isSuperAdmin && (
                      <div className="col-md-6 mb-3">
                        <label className="form-label">Username</label>
                        <input
                          type="text"
                          name="username"
                          className="form-control"
                          value={form.username}
                          onChange={handleChange}
                          disabled={editId}
                        />
                      </div>
                    )}
                    <div className="col-md-6 mb-3">
                      <label className="form-label">Nama Lengkap</label>
                      <input
                        type="text"
                        name="nama"
                        className="form-control"
                        value={form.nama}
                        onChange={handleChange}
                      />
                    </div>
                    <div className="col-md-6 mb-3">
                      <label className="form-label">Email</label>
                      <input
                        type="email"
                        name="email"
                        className="form-control"
                        value={form.email}
                        onChange={handleChange}
                      />
                    </div>
                    <div className="col-md-6 mb-3">
                      <label className="form-label">Telepon</label>
                      <input
                        type="text"
                        name="telepon"
                        className="form-control"
                        value={form.telepon}
                        onChange={handleChange}
                      />
                    </div>
                    {isSuperAdmin && (
                      <div className="col-md-6 mb-3">
                        <label className="form-label">Level User</label>
                        <select
                          name="levelid"
                          className="form-select"
                          value={form.levelid}
                          onChange={handleChange}
                        >
                          <option value="">-- Pilih Level --</option>
                          {levels.map((lvl) => (
                            <option key={lvl.id} value={lvl.levelid}>
                              {lvl.nama}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div className="col-md-6 mb-3">
                      <label className="form-label">Password</label>
                      <input
                        type="password"
                        name="password"
                        className="form-control"
                        placeholder={editId ? "Kosongkan jika tidak ingin mengubah password" : "Masukkan password"}
                        value={form.password}
                        onChange={handleChange}
                      />
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button className="btn btn-secondary" onClick={() => { setShowModal(false); resetForm(); }}>Batal</button>
                  <button className="btn btn-success" onClick={editId ? handleUpdate : handleAdd}>Simpan</button>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="card shadow-sm border-0">
          <div className="card-header bg-white d-flex justify-content-between align-items-center py-3">
            <h5 className="mb-0">Daftar User</h5>
            {isSuperAdmin && (
              <button
                className="btn btn-primary btn-sm"
                onClick={() => {
                  resetForm();
                  setShowModal(true);
                }}
              >
                Tambah User
              </button>
            )}
          </div>
              
          <div className="card-body">
            <div className="mb-3 w-25" style={{ minWidth: "200px" }}>
              <input
                type="text"
                className="form-control form-control-sm"
                placeholder="Cari username atau nama..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="table-responsive">
              <table className="table table-bordered table-striped table-hover align-middle">
                <thead className="table-dark">
                  <tr>
                    <th width="50">No</th>
                    <th>Username</th>
                    <th>Nama</th>
                    <th>Email</th>
                    <th>Telepon</th>
                    {isSuperAdmin && <th>Level</th>}
                    {isSuperAdmin && <th>Status</th>}
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={isSuperAdmin ? 7 : 5} className="text-center">
                        Data tidak ditemukan
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((user, index) => (
                      <tr key={user.id}>
                        <td>{index + 1}</td>
                        <td>{user.username}</td>
                        <td>
                          <button
                            className="btn btn-warning btn-sm me-2"
                            onClick={() => handleEdit(user)}
                          >
                            Edit
                          </button>
                          {user.nama}
                        </td>
                        <td>{user.email}</td>
                        <td>{user.telepon}</td>
                        {isSuperAdmin && <td>{getLevelName(user.levelid)}</td>}
                        {isSuperAdmin && (
                          <td>
                            <button
                              className={`btn btn-sm ${user.na === "Y" ? "btn-danger" : "btn-success"}`}
                              onClick={() => isSuperAdmin && toggleActive(user.id, user.na)}
                              disabled={!isSuperAdmin}
                              title={user.na === "Y" ? "Klik untuk mengaktifkan" : "Klik untuk menonaktifkan"}
                            >
                              {user.na === "Y" ? "Non Aktif" : "Aktif"}
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
  );
}