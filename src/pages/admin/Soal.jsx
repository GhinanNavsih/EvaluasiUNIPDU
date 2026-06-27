import { useEffect, useState } from "react";
import { collection, getDocs, setDoc, updateDoc, doc, deleteDoc } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";

const generateUUID = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return "soal_" + Date.now() + "_" + Math.random().toString(36).substring(2, 11);
};

export default function Soal() {
  const [soalList, setSoalList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");

  // Modal Visibility States
  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId] = useState(null);

  // Form States
  const [form, setForm] = useState({
    soal: "",
    opsi_a: "",
    opsi_b: "",
    opsi_c: "",
    opsi_d: "",
    jawaban: "",
  });

  const currentUser = JSON.parse(localStorage.getItem("adminUser")) || {};

  const insertHTML = (fieldName, startTag, endTag = "") => {
    const textarea = document.getElementById(fieldName);
    if (!textarea) return;

    const startPos = textarea.selectionStart;
    const endPos = textarea.selectionEnd;
    const text = textarea.value;
    const selectedText = text.substring(startPos, endPos);
    
    const replacement = startTag + selectedText + endTag;
    const newValue = text.substring(0, startPos) + replacement + text.substring(endPos);
    
    setForm((prev) => ({
      ...prev,
      [fieldName]: newValue
    }));

    setTimeout(() => {
      textarea.focus();
      const newCursorPos = startPos + startTag.length + selectedText.length + endTag.length;
      textarea.setSelectionRange(newCursorPos, newCursorPos);
    }, 50);
  };

  const clearTags = (fieldName) => {
    const textarea = document.getElementById(fieldName);
    if (!textarea) return;

    const startPos = textarea.selectionStart;
    const endPos = textarea.selectionEnd;
    const text = textarea.value;
    const selectedText = text.substring(startPos, endPos);

    const cleanedText = selectedText.replace(/<\/?[^>]+(>|$)/g, "");
    const newValue = text.substring(0, startPos) + cleanedText + text.substring(endPos);

    setForm((prev) => ({
      ...prev,
      [fieldName]: newValue
    }));

    setTimeout(() => {
      textarea.focus();
      const newCursorPos = startPos + cleanedText.length;
      textarea.setSelectionRange(newCursorPos, newCursorPos);
    }, 50);
  };

  const loadData = async () => {
    try {
      setLoading(true);
      const snapshot = await getDocs(collection(db, "soal"));
      const result = snapshot.docs.map((doc) => ({
        ...doc.data(),
        id: doc.id,
      }));
      // Sort by id / createdAt / default
      result.sort((a, b) => String(a.id || "").localeCompare(String(b.id || "")));
      setSoalList(result);
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal memuat data soal: " + error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const resetForm = () => {
    setForm({
      soal: "",
      opsi_a: "",
      opsi_b: "",
      opsi_c: "",
      opsi_d: "",
      jawaban: "",
    });
    setEditId(null);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const getFormattedDate = () => {
    return new Date().toISOString().split("T")[0]; // YYYY-MM-DD
  };

  // --- SAVE HANDLER (ADD / UPDATE) ---
  const handleSave = async () => {
    if (!form.soal.trim() || !form.opsi_a.trim() || !form.opsi_b.trim() || !form.opsi_c.trim() || !form.opsi_d.trim() || !form.jawaban) {
      Swal.fire("Peringatan", "Semua field (Soal, Pilihan A-D, dan Jawaban Benar) wajib diisi", "warning");
      return;
    }

    try {
      const today = getFormattedDate();
      const editor = currentUser.username || "admin";

      if (editId) {
        // Edit Soal
        const docRef = doc(db, "soal", editId);
        await updateDoc(docRef, {
          soal: form.soal.trim(),
          opsi_a: form.opsi_a.trim(),
          opsi_b: form.opsi_b.trim(),
          opsi_c: form.opsi_c.trim(),
          opsi_d: form.opsi_d.trim(),
          jawaban: form.jawaban,
          loginedit: editor,
          tanggaledit: new Date(),
        });
        Swal.fire("Berhasil", "Soal berhasil diperbarui", "success");
      } else {
        // Tambah Soal
        const newId = generateUUID();
        const payload = {
          id: newId,
          soal: form.soal.trim(),
          opsi_a: form.opsi_a.trim(),
          opsi_b: form.opsi_b.trim(),
          opsi_c: form.opsi_c.trim(),
          opsi_d: form.opsi_d.trim(),
          jawaban: form.jawaban,
          na: "N",
          loginedit: editor,
          tanggaledit: new Date(),
          tgl_input: new Date(),
        };
        await setDoc(doc(db, "soal", newId), payload);
        Swal.fire("Berhasil", "Soal baru berhasil ditambahkan", "success");
      }

      setShowModal(false);
      resetForm();
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal menyimpan data: " + error.message, "error");
    }
  };

  // --- EDIT SOAL HANDLER ---
  const handleEdit = (item) => {
    setEditId(item.id || item.id);
    setForm({
      soal: item.soal || "",
      opsi_a: item.opsi_a || "",
      opsi_b: item.opsi_b || "",
      opsi_c: item.opsi_c || "",
      opsi_d: item.opsi_d || "",
      jawaban: item.jawaban || "",
    });
    setShowModal(true);
  };

  // --- TOGGLE STATUS HANDLER ---
  const toggleActiveStatus = async (item) => {
    const currentNa = item.na || "N";
    const newNa = currentNa === "Y" ? "N" : "Y";

    try {
      const docRef = doc(db, "soal", item.id);
      await updateDoc(docRef, {
        na: newNa,
      });

      Swal.fire({
        title: "Berhasil",
        text: `Status Soal diubah menjadi ${newNa === "Y" ? "Tidak Aktif" : "Aktif"}`,
        icon: "success",
        timer: 1500,
        showConfirmButton: false,
      });
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal mengubah status soal: " + error.message, "error");
    }
  };

  // --- DELETE SOAL HANDLER ---
  const handleDelete = async (item) => {
    const result = await Swal.fire({
      title: "Hapus Soal ini?",
      text: "Pertanyaan beserta pilihan jawabannya akan dihapus secara permanen.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#C82840",
      confirmButtonText: "Ya, Hapus",
      cancelButtonText: "Batal",
    });

    if (!result.isConfirmed) return;

    try {
      await deleteDoc(doc(db, "soal", item.id));
      Swal.fire("Berhasil", "Soal berhasil dihapus", "success");
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal menghapus soal: " + error.message, "error");
    }
  };

  // Filter questions list by search text
  const filteredSoal = soalList.filter((item) => {
    const qText = item.soal || "";
    return qText.toLowerCase().includes(search.toLowerCase());
  });

  return (
    <div className="container-fluid">
      <h1 className="mb-4 fs-3">Manajemen Soal PMB</h1>

      {/* MODAL TAMBAH / EDIT SOAL */}
      {showModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header admin-modal-header text-white">
                <h5 className="modal-title">{editId ? "Edit Soal Ujian" : "Tambah Soal Ujian"}</h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => {
                    setShowModal(false);
                    resetForm();
                  }}
                ></button>
              </div>
              <div className="modal-body">
                <div className="row">
                  {/* Pertanyaan */}
                  <div className="col-12 mb-3">
                    <label className="form-label fw-semibold">Soal / Pertanyaan</label>
                    <div className="d-flex gap-1 mb-1 bg-light p-1 border rounded-top" style={{ borderBottom: "none" }}>
                      <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTML("soal", "<b>", "</b>")} title="Teks Tebal"><strong>B</strong></button>
                      <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTML("soal", "<i>", "</i>")} title="Teks Miring"><em>I</em></button>
                      <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTML("soal", "<u>", "</u>")} title="Teks Garis Bawah"><u>U</u></button>
                      <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTML("soal", "<br>")} title="Ganti Baris (Line Break)">↵ Break</button>
                      <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTML("soal", "<p>", "</p>")} title="Paragraf">&para; Paragraph</button>
                      <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => clearTags("soal")} title="Bersihkan Format">🧹 Clear</button>
                    </div>
                    <textarea
                      id="soal"
                      name="soal"
                      className="form-control"
                      rows="3"
                      style={{ borderTopLeftRadius: 0, borderTopRightRadius: 0 }}
                      placeholder="Masukkan teks soal..."
                      value={form.soal}
                      onChange={handleChange}
                    ></textarea>
                  </div>

                  {/* Opsi A & B */}
                  <div className="col-md-6 mb-3">
                    <label className="form-label fw-semibold">Jawaban A</label>
                    <input
                      type="text"
                      name="opsi_a"
                      className="form-control"
                      placeholder="Pilihan jawaban A"
                      value={form.opsi_a}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="col-md-6 mb-3">
                    <label className="form-label fw-semibold">Jawaban B</label>
                    <input
                      type="text"
                      name="opsi_b"
                      className="form-control"
                      placeholder="Pilihan jawaban B"
                      value={form.opsi_b}
                      onChange={handleChange}
                    />
                  </div>

                  {/* Opsi C & D */}
                  <div className="col-md-6 mb-3">
                    <label className="form-label fw-semibold">Jawaban C</label>
                    <input
                      type="text"
                      name="opsi_c"
                      className="form-control"
                      placeholder="Pilihan jawaban C"
                      value={form.opsi_c}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="col-md-6 mb-3">
                    <label className="form-label fw-semibold">Jawaban D</label>
                    <input
                      type="text"
                      name="opsi_d"
                      className="form-control"
                      placeholder="Pilihan jawaban D"
                      value={form.opsi_d}
                      onChange={handleChange}
                    />
                  </div>

                  {/* Kunci Jawaban */}
                  <div className="col-12 mb-3">
                    <label className="form-label fw-semibold">Jawaban Benar</label>
                    <select
                      name="jawaban"
                      className="form-select"
                      value={form.jawaban}
                      onChange={handleChange}
                    >
                      <option value="">-- Pilih Kunci Jawaban --</option>
                      <option value="A">A</option>
                      <option value="B">B</option>
                      <option value="C">C</option>
                      <option value="D">D</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    setShowModal(false);
                    resetForm();
                  }}
                >
                  Batal
                </button>
                <button className="btn btn-success" onClick={handleSave}>
                  Simpan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TABLE DATA LIST */}
      <div className="card shadow-sm border-0">
        <div className="card-header bg-white d-flex justify-content-between align-items-center py-3">
          <h5 className="mb-0">Daftar Soal Ujian Masuk</h5>
          <button className="btn btn-primary btn-sm" onClick={() => setShowModal(true)}>
            Tambah Soal
          </button>
        </div>

        <div className="card-body">
          {/* Search box */}
          <div className="mb-3 w-25" style={{ minWidth: "250px" }}>
            <input
              type="text"
              className="form-control form-control-sm"
              placeholder="Cari soal..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="table-responsive">
            <table className="table table-bordered table-striped table-hover align-middle">
              <thead className="table-dark">
                <tr>
                  <th width="60">No</th>
                  <th>Soal</th>
                  <th width="300">Pilihan Jawaban</th>
                  <th width="100">Kunci</th>
                  <th width="100">Status</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="5" className="text-center py-4">
                      Memuat data soal...
                    </td>
                  </tr>
                ) : filteredSoal.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="text-center py-4">
                      Tidak ada data soal ditemukan
                    </td>
                  </tr>
                ) : (
                  filteredSoal.map((item, index) => {
                    const isActive = (item.na || "N") !== "Y";

                    return (
                      <tr key={item.id}>
                        <td>{index + 1}</td>
                        <td>
                          <div className="d-flex align-items-start">
                            <button
                              className="btn btn-warning btn-sm me-2 flex-shrink-0"
                              onClick={() => handleEdit(item)}
                              title="Edit Soal"
                            >
                              Edit
                            </button>
                            <div className="d-inline-block text-wrap" dangerouslySetInnerHTML={{ __html: item.soal }} />
                          </div>
                        </td>
                        <td>
                          <div style={{ fontSize: "12px" }}>
                            <div><strong>A:</strong> {item.opsi_a}</div>
                            <div><strong>B:</strong> {item.opsi_b}</div>
                            <div><strong>C:</strong> {item.opsi_c}</div>
                            <div><strong>D:</strong> {item.opsi_d}</div>
                          </div>
                        </td>
                        <td className="text-center fw-bold text-primary">
                          {item.jawaban}
                        </td>
                        <td className="text-center">
                          <button
                            className={`btn btn-sm ${isActive ? "btn-success" : "btn-danger"}`}
                            onClick={() => toggleActiveStatus(item)}
                            title={isActive ? "Klik untuk menonaktifkan" : "Klik untuk mengaktifkan"}
                          >
                            {isActive ? "Aktif" : "Tidak Aktif"}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
