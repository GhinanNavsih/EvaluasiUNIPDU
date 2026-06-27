import { useEffect, useState } from "react";
import { collection, getDocs, setDoc, updateDoc, doc, deleteDoc, query, where } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";

export default function Fakultas() {
  const [fakultasData, setFakultasData] = useState([]);
  const [prodiData, setProdiData] = useState([]);
  const [loading, setLoading] = useState(false);

  // Selection states
  const [selectedFakultasId, setSelectedFakultasId] = useState(null);
  const [selectedFakultasNama, setSelectedFakultasNama] = useState("");

  // Search states
  const [searchFakultas, setSearchFakultas] = useState("");
  const [searchProdi, setSearchProdi] = useState("");

  // Modal Visibility States
  const [showFakultasModal, setShowFakultasModal] = useState(false);
  const [showProdiModal, setShowProdiModal] = useState(false);

  // Edit IDs
  const [editFakultasId, setEditFakultasId] = useState(null); // Document ID (usually string of fakultasid)
  const [editProdiId, setEditProdiId] = useState(null); // Document ID (usually string of prodiid)

  // Form States
  const [fakultasForm, setFakultasForm] = useState({
    fakultasid: "",
    nama: "",
    pejabat: "",
    jabatan: "",
    na: "N",
  });

  const [prodiForm, setProdiForm] = useState({
    prodiid: "",
    fakultasid: "",
    nama: "",
    gelar: "",
    biayadaftar: 0,
    akreditasi: "",
    na: "N",
    statusasli: "Y",
  });

  const loadData = async () => {
    try {
      setLoading(true);
      // Fetch Fakultas
      const fakSnap = await getDocs(collection(db, "fakultas"));
      const fData = fakSnap.docs.map((doc) => ({
        ...doc.data(),
        id: doc.id,
      }));
      // Sort by fakultasid ASC
      fData.sort((a, b) => Number(a.fakultasid || 0) - Number(b.fakultasid || 0));
      setFakultasData(fData);

      // Fetch Prodi
      const prodiSnap = await getDocs(collection(db, "prodi"));
      const pData = prodiSnap.docs.map((doc) => ({
        ...doc.data(),
        id: doc.id,
      }));
      // Sort by prodiid ASC
      pData.sort((a, b) => Number(a.prodiid || 0) - Number(b.prodiid || 0));
      setProdiData(pData);
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal memuat data: " + error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // --- FAKULTAS CRUD HANDLERS ---
  const resetFakultasForm = () => {
    setFakultasForm({
      fakultasid: "",
      nama: "",
      pejabat: "",
      jabatan: "",
      na: "N",
    });
    setEditFakultasId(null);
  };

  const handleFakultasChange = (e) => {
    const { name, value } = e.target;
    setFakultasForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const saveFakultas = async () => {
    if (!fakultasForm.fakultasid || !fakultasForm.nama) {
      return Swal.fire("Peringatan", "Kode Fakultas dan Nama Fakultas wajib diisi", "warning");
    }

    const cleanFakultasId = isNaN(fakultasForm.fakultasid)
      ? fakultasForm.fakultasid
      : Number(fakultasForm.fakultasid);

    try {
      const currentUser = JSON.parse(localStorage.getItem("adminUser")) || {};
      const username = currentUser.username || "admin";

      if (!editFakultasId) {
        // Check duplication for new id
        const checkSnap = fakultasData.some(f => String(f.fakultasid) === String(cleanFakultasId));
        if (checkSnap) {
          return Swal.fire("Peringatan", "Kode Fakultas sudah digunakan", "warning");
        }

        const payload = {
          fakultasid: cleanFakultasId,
          nama: fakultasForm.nama,
          pejabat: fakultasForm.pejabat || "",
          jabatan: fakultasForm.jabatan || "",
          na: fakultasForm.na,
          kodeid: "SISFO",
          startnofakultas: 0,
          nofakultas: 0,
          nipy: 0,
          keterangan: "NULL",
          loginbuat: username,
          tanggalbuat: new Date().toISOString().split("T")[0],
        };

        await setDoc(doc(db, "fakultas", String(cleanFakultasId)), payload);
        Swal.fire("Berhasil", "Fakultas berhasil ditambahkan", "success");
      } else {
        const docRef = doc(db, "fakultas", editFakultasId);
        const payload = {
          nama: fakultasForm.nama,
          pejabat: fakultasForm.pejabat || "",
          jabatan: fakultasForm.jabatan || "",
          na: fakultasForm.na,
          loginedit: username,
          tanggaledit: new Date().toISOString().split("T")[0],
        };

        await updateDoc(docRef, payload);
        Swal.fire("Berhasil", "Fakultas berhasil diupdate", "success");
      }

      setShowFakultasModal(false);
      resetFakultasForm();
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal menyimpan data fakultas: " + error.message, "error");
    }
  };

  const editFakultas = (fak) => {
    setEditFakultasId(fak.id);
    setFakultasForm({
      fakultasid: String(fak.fakultasid || fak.id),
      nama: fak.nama || "",
      pejabat: fak.pejabat || "",
      jabatan: fak.jabatan || "",
      na: fak.na || "N",
    });
    setShowFakultasModal(true);
  };

  const toggleFakultasStatus = async (fak) => {
    const nextNa = fak.na === "Y" ? "N" : "Y";
    try {
      await updateDoc(doc(db, "fakultas", fak.id), {
        na: nextNa,
      });
      loadData();
      Swal.fire({
        title: "Berhasil",
        text: `Status Fakultas berhasil diubah`,
        icon: "success",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal mengubah status fakultas: " + error.message, "error");
    }
  };

  // --- PRODI CRUD HANDLERS ---
  const resetProdiForm = () => {
    setProdiForm({
      prodiid: "",
      fakultasid: selectedFakultasId || "",
      nama: "",
      gelar: "",
      biayadaftar: 0,
      akreditasi: "",
      na: "N",
      statusasli: "Y",
    });
    setEditProdiId(null);
  };

  const handleProdiChange = (e) => {
    const { name, value } = e.target;
    setProdiForm((prev) => ({
      ...prev,
      [name]: name === "biayadaftar" ? Number(value || 0) : value,
    }));
  };

  const saveProdi = async () => {
    const targetFakultasId = prodiForm.fakultasid || selectedFakultasId;
    if (!prodiForm.prodiid || !prodiForm.nama || !targetFakultasId) {
      return Swal.fire("Peringatan", "Kode Prodi, Nama, dan Fakultas wajib diisi", "warning");
    }

    const cleanProdiId = isNaN(prodiForm.prodiid) ? prodiForm.prodiid : Number(prodiForm.prodiid);
    const cleanFakultasId = isNaN(targetFakultasId) ? targetFakultasId : Number(targetFakultasId);

    try {
      const currentUser = JSON.parse(localStorage.getItem("adminUser")) || {};
      const username = currentUser.username || "admin";

      if (!editProdiId) {
        // Check duplicate
        const checkSnap = prodiData.some((p) => String(p.prodiid) === String(cleanProdiId));
        if (checkSnap) {
          return Swal.fire("Peringatan", "Kode Prodi sudah digunakan", "warning");
        }

        const payload = {
          prodiid: cleanProdiId,
          fakultasid: cleanFakultasId,
          nama: prodiForm.nama,
          gelar: prodiForm.gelar || "",
          biayadaftar: Number(prodiForm.biayadaftar || 0),
          akreditasi: prodiForm.akreditasi || "",
          na: prodiForm.na || "N",
          statusasli: prodiForm.statusasli || "Y",
          // default/safe system values
          masastudireguler: 8,
          defkehadiran: 16,
          pajakhonordosen: 10,
          persenpmb: 0,
          prodidiktiid: 0,
          cekprasyarat: "Y",
          nama_en: "",
          id_sms: "",
          startnoprodi: 0,
          denda1: 0,
          denda2: 0,
          noprodi: 0,
          noskdikti: "",
          noskban: "",
          pejabat: "",
          jabatan: "",
          formatnim: "",
          dapatpindahprodi: "",
          keterangan: "NULL",
          batasstudi: 8,
          namasesi: "Semester",
          kodeid: "SISFO",
          defsks: 20,
          id_bahasa_kuliah: 1,
          totalsks: 160,
          gelar_p: "",
          program: "",
          loginbuat: username,
          tanggalbuat: new Date().toISOString().split("T")[0],
        };

        await setDoc(doc(db, "prodi", String(cleanProdiId)), payload);
        Swal.fire("Berhasil", "Prodi berhasil ditambahkan", "success");
      } else {
        const payload = {
          fakultasid: cleanFakultasId,
          nama: prodiForm.nama,
          gelar: prodiForm.gelar || "",
          biayadaftar: Number(prodiForm.biayadaftar || 0),
          akreditasi: prodiForm.akreditasi || "",
          na: prodiForm.na || "N",
          loginedit: username,
          tanggaledit: new Date().toISOString().split("T")[0],
        };

        await updateDoc(doc(db, "prodi", editProdiId), payload);
        Swal.fire("Berhasil", "Prodi berhasil diupdate", "success");
      }

      setShowProdiModal(false);
      resetProdiForm();
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal menyimpan data prodi: " + error.message, "error");
    }
  };

  const editProdi = (prod) => {
    setEditProdiId(prod.id);
    setProdiForm({
      prodiid: String(prod.prodiid || prod.id),
      fakultasid: String(prod.fakultasid || ""),
      nama: prod.nama || "",
      gelar: prod.gelar || "",
      biayadaftar: prod.biayadaftar || 0,
      akreditasi: prod.akreditasi || "",
      na: prod.na || "N",
      statusasli: prod.statusasli || "Y",
    });
    setShowProdiModal(true);
  };

  const toggleProdiStatus = async (prod) => {
    const nextNa = prod.na === "Y" ? "N" : "Y";
    try {
      await updateDoc(doc(db, "prodi", prod.id), {
        na: nextNa,
      });
      loadData();
      Swal.fire({
        title: "Berhasil",
        text: `Status Prodi berhasil diubah`,
        icon: "success",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal mengubah status prodi: " + error.message, "error");
    }
  };

  // --- DUPLICATE PRODI ---
  const duplicateProdi = async (prod) => {
    const originalProdiID = prod.prodiid || prod.id;
    
    // Count how many prodids start with originalProdiID structure
    const matchingProdis = prodiData.filter(p => String(p.prodiid).startsWith(String(originalProdiID)));
    let suffix = matchingProdis.length;
    let newProdiId = String(originalProdiID) + suffix;

    // Check availability loop
    while (prodiData.some(p => String(p.prodiid) === newProdiId || String(p.id) === newProdiId)) {
      suffix++;
      newProdiId = String(originalProdiID) + suffix;
    }

    const cleanNewProdiId = isNaN(newProdiId) ? newProdiId : Number(newProdiId);

    const result = await Swal.fire({
      title: "Duplikat Prodi?",
      text: `Buat salinan untuk Prodi: ${prod.nama}? Kode baru: ${cleanNewProdiId}`,
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Ya, Duplikat",
      cancelButtonText: "Batal",
    });

    if (!result.isConfirmed) return;

    try {
      setLoading(true);
      const currentUser = JSON.parse(localStorage.getItem("adminUser")) || {};
      const username = currentUser.username || "admin";

      const payload = {
        ...prod,
        id: String(cleanNewProdiId),
        prodiid: cleanNewProdiId,
        nama: `${prod.nama} (Copy)`,
        statusasli: "N", // Copy is not the original
        loginbuat: username,
        tanggalbuat: new Date().toISOString().split("T")[0],
        tanggaledit: null,
        loginedit: null,
      };

      await setDoc(doc(db, "prodi", String(cleanNewProdiId)), payload);
      Swal.fire("Berhasil", "Prodi berhasil diduplikat", "success");
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal menduplikasi prodi: " + error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  // --- FILTERS ---
  const filteredFakultas = fakultasData.filter((fak) => {
    const nama = String(fak.nama || "").toLowerCase();
    const code = String(fak.fakultasid || fak.id || "").toLowerCase();
    const query = searchFakultas.toLowerCase();
    return nama.includes(query) || code.includes(query);
  });

  const filteredProdi = prodiData
    .filter((prod) => {
      const parentId = String(prod.fakultasid || "");
      return parentId === String(selectedFakultasId);
    })
    .filter((prod) => {
      const nama = String(prod.nama || "").toLowerCase();
      const code = String(prod.prodiid || prod.id || "").toLowerCase();
      const query = searchProdi.toLowerCase();
      return nama.includes(query) || code.includes(query);
    });

  return (
    <div className="container-fluid">
      <h1 className="mb-4 fs-3">Fakultas & Program Studi</h1>

      {loading && (
        <div className="alert alert-info py-2" role="status">
          Memproses data... Mohon tunggu.
        </div>
      )}

      <div className="row">
        {/* FAKULTAS SECTION */}
        <div className="col-12 mb-4">
          <div className="card shadow-sm border-0">
            <div className="card-header bg-white d-flex justify-content-between align-items-center py-3">
              <h5 className="mb-0 text-dark">Daftar Fakultas</h5>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => {
                  resetFakultasForm();
                  setShowFakultasModal(true);
                }}
              >
                Tambah Fakultas
              </button>
            </div>
            <div className="card-body">
              <div className="mb-3 w-25" style={{ minWidth: "200px" }}>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Cari kode atau nama..."
                  value={searchFakultas}
                  onChange={(e) => setSearchFakultas(e.target.value)}
                />
              </div>

              <div className="table-responsive">
                <table className="table table-bordered table-striped table-hover align-middle">
                  <thead className="table-dark">
                    <tr>
                      <th width="50">No</th>
                      <th>Kode</th>
                      <th>Nama Fakultas</th>
                      <th>Pejabat / Dekan</th>
                      <th width="120">Status</th>
                      <th width="150">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredFakultas.length === 0 ? (
                      <tr>
                        <td colSpan="6" className="text-center">
                          Belum ada data fakultas
                        </td>
                      </tr>
                    ) : (
                      filteredFakultas.map((fak, index) => {
                        const isSelected = String(selectedFakultasId) === String(fak.fakultasid || fak.id);
                        const countProdi = prodiData.filter(
                          (p) => String(p.fakultasid) === String(fak.fakultasid || fak.id)
                        ).length;

                        return (
                          <tr
                            key={fak.id}
                            className={isSelected ? "table-light fw-medium border-primary" : ""}
                          >
                            <td>{index + 1}</td>
                            <td>
                              <button
                                className="btn btn-warning btn-xs me-2"
                                onClick={() => editFakultas(fak)}
                                style={{ padding: "0.2rem 0.4rem", fontSize: "0.75rem" }}
                              >
                                Edit
                              </button>
                              {fak.fakultasid}
                            </td>
                            <td>{fak.nama}</td>
                            <td>
                              {fak.pejabat || "-"}
                              {fak.jabatan && (
                                <>
                                  <br />
                                  <small className="text-muted">{fak.jabatan}</small>
                                </>
                              )}
                            </td>
                            <td>
                              <button
                                className={`btn btn-sm ${fak.na === "Y" ? "btn-danger" : "btn-success"}`}
                                onClick={() => toggleFakultasStatus(fak)}
                                title={fak.na === "Y" ? "Klik untuk mengaktifkan" : "Klik untuk menonaktifkan"}
                              >
                                {fak.na === "Y" ? "Tidak Aktif" : "Aktif"}
                              </button>
                            </td>
                            <td>
                              <button
                                className={`btn btn-sm ${
                                  isSelected ? "btn-success text-white" : "btn-outline-primary"
                                }`}
                                onClick={() => {
                                  setSelectedFakultasId(String(fak.fakultasid || fak.id));
                                  setSelectedFakultasNama(fak.nama);
                                }}
                              >
                                Lihat Prodi ({countProdi})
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

        {/* PRODI SECTION */}
        {selectedFakultasId && (
          <div className="col-12 mb-4">
            <div className="card shadow-sm border-0">
              <div className="card-header bg-white d-flex justify-content-between align-items-center py-3">
                <h5 className="mb-0 text-dark">
                  Daftar Program Studi untuk "{selectedFakultasNama}"
                </h5>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    resetProdiForm();
                    setShowProdiModal(true);
                  }}
                >
                  Tambah Prodi
                </button>
              </div>
              <div className="card-body">
                <div className="mb-3 w-25" style={{ minWidth: "200px" }}>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    placeholder="Cari kode atau nama..."
                    value={searchProdi}
                    onChange={(e) => setSearchProdi(e.target.value)}
                  />
                </div>

                <div className="table-responsive">
                  <table className="table table-bordered table-striped table-hover align-middle">
                    <thead className="table-dark">
                      <tr>
                        <th width="50">No</th>
                        <th>Kode</th>
                        <th>Nama Prodi / Gelar</th>
                        <th>Tambahan Biaya Daftar</th>
                        <th>Akreditasi</th>
                        <th width="120">Status</th>
                        <th width="100">Duplikat</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredProdi.length === 0 ? (
                        <tr>
                          <td colSpan="7" className="text-center">
                            Belum ada program studi di fakultas ini
                          </td>
                        </tr>
                      ) : (
                        filteredProdi.map((prod, index) => {
                          const formattedBiaya = Number(prod.biayadaftar || 0).toLocaleString("id-ID");
                          const isOriginal = prod.statusasli === "Y";

                          return (
                            <tr key={prod.id}>
                              <td>{index + 1}</td>
                              <td>
                                <button
                                  className="btn btn-warning btn-xs me-2"
                                  onClick={() => editProdi(prod)}
                                  style={{ padding: "0.2rem 0.4rem", fontSize: "0.75rem" }}
                                >
                                  Edit
                                </button>
                                {prod.prodiid}
                              </td>
                              <td>
                                <span className="fw-medium">{prod.nama}</span>
                                {prod.gelar && (
                                  <span className="text-muted ms-2">({prod.gelar})</span>
                                )}
                              </td>
                              <td>Rp. {formattedBiaya}</td>
                              <td>{prod.akreditasi || "-"}</td>
                              <td>
                                <button
                                  className={`btn btn-sm ${prod.na === "Y" ? "btn-danger" : "btn-success"}`}
                                  onClick={() => toggleProdiStatus(prod)}
                                  title={prod.na === "Y" ? "Klik untuk mengaktifkan" : "Klik untuk menonaktifkan"}
                                >
                                  {prod.na === "Y" ? "Tidak Aktif" : "Aktif"}
                                </button>
                              </td>
                              <td>
                                {isOriginal ? (
                                  <button
                                    className="btn btn-outline-info btn-xs"
                                    onClick={() => duplicateProdi(prod)}
                                    title="Duplikasi Program Studi"
                                    style={{ padding: "0.2rem 0.4rem", fontSize: "0.75rem" }}
                                  >
                                    Duplikat
                                  </button>
                                ) : (
                                  <span className="text-muted small">Copy</span>
                                )}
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
        )}
      </div>

      {/* MODAL FAKULTAS */}
      {showFakultasModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header admin-modal-header text-white">
                <h5 className="modal-title">
                  {editFakultasId ? "Edit Fakultas" : "Tambah Fakultas"}
                </h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => {
                    setShowFakultasModal(false);
                    resetFakultasForm();
                  }}
                ></button>
              </div>
              <div className="modal-body">
                <div className="row">
                  <div className="col-md-6 mb-3">
                    <label className="form-label">Kode Fakultas</label>
                    <input
                      type="text"
                      name="fakultasid"
                      className="form-control"
                      value={fakultasForm.fakultasid}
                      onChange={handleFakultasChange}
                      disabled={editFakultasId !== null}
                      placeholder="Contoh: 1"
                    />
                  </div>
                  <div className="col-md-6 mb-3">
                    <label className="form-label">Nama Fakultas</label>
                    <input
                      type="text"
                      name="nama"
                      className="form-control"
                      value={fakultasForm.nama}
                      onChange={handleFakultasChange}
                      placeholder="Nama Fakultas"
                    />
                  </div>
                  <div className="col-md-6 mb-3">
                    <label className="form-label">Nama Pejabat / Dekan</label>
                    <input
                      type="text"
                      name="pejabat"
                      className="form-control"
                      value={fakultasForm.pejabat}
                      onChange={handleFakultasChange}
                      placeholder="Contoh: Nama Dekan, M.Pd"
                    />
                  </div>
                  <div className="col-md-6 mb-3">
                    <label className="form-label">Jabatan</label>
                    <input
                      type="text"
                      name="jabatan"
                      className="form-control"
                      value={fakultasForm.jabatan}
                      onChange={handleFakultasChange}
                      placeholder="Contoh: Dekan Fakultas Agama Islam"
                    />
                  </div>
                  <div className="col-md-6 mb-3">
                    <label className="form-label">Status Aktif</label>
                    <select
                      name="na"
                      className="form-select"
                      value={fakultasForm.na}
                      onChange={handleFakultasChange}
                    >
                      <option value="N">Aktif</option>
                      <option value="Y">Tidak Aktif</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    setShowFakultasModal(false);
                    resetFakultasForm();
                  }}
                >
                  Batal
                </button>
                <button className="btn btn-success" onClick={saveFakultas}>
                  Simpan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL PRODI */}
      {showProdiModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header admin-modal-header text-white">
                <h5 className="modal-title">
                  {editProdiId ? "Edit Program Studi" : "Tambah Program Studi"}
                </h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => {
                    setShowProdiModal(false);
                    resetProdiForm();
                  }}
                ></button>
              </div>
              <div className="modal-body">
                <div className="row">
                  <div className="col-md-4 mb-3">
                    <label className="form-label">Induk Fakultas</label>
                    <select
                      name="fakultasid"
                      className="form-select"
                      value={prodiForm.fakultasid}
                      onChange={handleProdiChange}
                      disabled={editProdiId !== null}
                    >
                      <option value="">-- Pilih Fakultas --</option>
                      {fakultasData.map((f) => (
                        <option key={f.id} value={f.fakultasid}>
                          {f.nama}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-4 mb-3">
                    <label className="form-label">Kode Prodi</label>
                    <input
                      type="text"
                      name="prodiid"
                      className="form-control"
                      value={prodiForm.prodiid}
                      onChange={handleProdiChange}
                      disabled={editProdiId !== null}
                      placeholder="Contoh: 11"
                    />
                  </div>
                  <div className="col-md-4 mb-3">
                    <label className="form-label">Nama Prodi</label>
                    <input
                      type="text"
                      name="nama"
                      className="form-control"
                      value={prodiForm.nama}
                      onChange={handleProdiChange}
                      placeholder="Contoh: S1 Pendidikan Agama Islam"
                    />
                  </div>
                  <div className="col-md-4 mb-3">
                    <label className="form-label">Gelar</label>
                    <input
                      type="text"
                      name="gelar"
                      className="form-control"
                      value={prodiForm.gelar}
                      onChange={handleProdiChange}
                      placeholder="Contoh: S.Pd."
                    />
                  </div>
                  <div className="col-md-4 mb-3">
                    <label className="form-label">Tambahan Biaya Daftar</label>
                    <input
                      type="number"
                      name="biayadaftar"
                      className="form-control"
                      value={prodiForm.biayadaftar}
                      onChange={handleProdiChange}
                      placeholder="Contoh: 150000"
                    />
                  </div>
                  <div className="col-md-4 mb-3">
                    <label className="form-label">Akreditasi</label>
                    <input
                      type="text"
                      name="akreditasi"
                      className="form-control"
                      value={prodiForm.akreditasi}
                      onChange={handleProdiChange}
                      placeholder="Contoh: Unggul"
                    />
                  </div>
                  <div className="col-md-4 mb-3">
                    <label className="form-label">Status Aktif</label>
                    <select
                      name="na"
                      className="form-select"
                      value={prodiForm.na}
                      onChange={handleProdiChange}
                    >
                      <option value="N">Aktif</option>
                      <option value="Y">Tidak Aktif</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    setShowProdiModal(false);
                    resetProdiForm();
                  }}
                >
                  Batal
                </button>
                <button className="btn btn-success" onClick={saveProdi}>
                  Simpan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
