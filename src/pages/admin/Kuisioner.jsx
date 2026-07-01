import { useEffect, useState } from "react";
import { collection, getDocs, setDoc, updateDoc, doc } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";

export default function Kuisioner() {
  const currentUser = JSON.parse(localStorage.getItem("adminUser")) || {};
  const username = currentUser.username || "admin";

  const [kuisionerData, setKuisionerData] = useState([]);
  const [details, setDetails] = useState([]);
  const [jenisList, setJenisList] = useState([]);
  const [kelengkapanList, setKelengkapanList] = useState([]);
  const [loading, setLoading] = useState(false);

  // Selection states
  const [selectedKuisionerId, setSelectedKuisionerId] = useState(null);
  const [selectedKuisionerNama, setSelectedKuisionerNama] = useState("");

  // Search states
  const [searchKuisioner, setSearchKuisioner] = useState("");
  const [searchDetail, setSearchDetail] = useState("");

  // Modals Visibility
  const [showKuisionerModal, setShowKuisionerModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);

  // Edit states
  const [editKuisionerId, setEditKuisionerId] = useState(null); // Document ID in Firestore (string matching kuisionerid)
  const [editDetailId, setEditDetailId] = useState(null); // Document ID in Firestore (string matching daftarkuisionerid)

  // Form states
  const [kuisionerForm, setKuisionerForm] = useState({
    nama: "",
    tahunid: "",
    jenisid: "",
  });

  const [detailForm, setDetailForm] = useState({
    nama: "",
    jeniskelengkapanid: "",
    periode: "0",
    tahapan: "0",
  });

  // Seed default data for empty helper collections helper
  const seedHelpersIfNeeded = async () => {
    try {
      const jSnap = await getDocs(collection(db, "jenis"));
      if (jSnap.empty) {
        // Seed standard assessment types
        await setDoc(doc(db, "jenis", "1"), {
          jenisid: 1,
          nama: "Penilaian Dosen",
          rincian: "Evaluasi Pembelajaran oleh Mahasiswa",
        });
        await setDoc(doc(db, "jenis", "2"), {
          jenisid: 2,
          nama: "Penilaian Tendik",
          rincian: "Evaluasi Layanan Administrasi",
        });
      }

      const kSnap = await getDocs(collection(db, "jenis_kelengkapan"));
      if (kSnap.empty) {
        // Seed standard kelengkapan types
        await setDoc(doc(db, "jenis_kelengkapan", "1"), {
          jeniskelengkapanid: 1,
          nama: "Pembelajaran (PBM)",
        });
        await setDoc(doc(db, "jenis_kelengkapan", "2"), {
          jeniskelengkapanid: 2,
          nama: "Sarana Prasarana",
        });
      }
    } catch (err) {
      console.error("Gagal menyemai data pembantu:", err);
    }
  };

  const loadData = async () => {
    try {
      setLoading(true);
      await seedHelpersIfNeeded();

      // Fetch Jenis List
      const jSnap = await getDocs(collection(db, "jenis"));
      const jData = jSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      jData.sort((a, b) => Number(a.jenisid || 0) - Number(b.jenisid || 0));
      setJenisList(jData);

      // Fetch Kelengkapan List
      const kSnap = await getDocs(collection(db, "jenis_kelengkapan"));
      const kData = kSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      kData.sort((a, b) => Number(a.jeniskelengkapanid || 0) - Number(b.jeniskelengkapanid || 0));
      setKelengkapanList(kData);

      // Fetch Kuisioner Master
      const kMasterSnap = await getDocs(collection(db, "kuisioner"));
      const kMasterData = kMasterSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      kMasterData.sort((a, b) => Number(b.tahunid || 0) - Number(a.tahunid || 0));
      setKuisionerData(kMasterData);
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal memuat data: " + error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const loadDetails = async (kuisionerId) => {
    if (!kuisionerId) return;
    try {
      setLoading(true);
      const dSnap = await getDocs(collection(db, "daftar_kuisioner"));
      const dData = dSnap.docs
        .map(doc => ({ ...doc.data(), id: doc.id }))
        .filter(d => Number(d.kuisionerid) === Number(kuisionerId));
      dData.sort((a, b) => Number(a.urutan || 0) - Number(b.urutan || 0));
      setDetails(dData);
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal memuat rincian kuisioner: " + error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // --- MASTER CRUD HANDLERS ---
  const resetKuisionerForm = () => {
    setKuisionerForm({
      nama: "",
      tahunid: "",
      jenisid: jenisList.length > 0 ? String(jenisList[0].jenisid) : "",
    });
    setEditKuisionerId(null);
  };

  const handleKuisionerChange = (e) => {
    const { name, value } = e.target;
    setKuisionerForm(prev => ({ ...prev, [name]: value }));
  };

  const saveKuisioner = async () => {
    if (!kuisionerForm.nama || !kuisionerForm.tahunid || !kuisionerForm.jenisid) {
      return Swal.fire("Peringatan", "Nama, Tahun Akademik, dan Jenis wajib diisi/dipilih", "warning");
    }

    try {
      setLoading(true);
      if (!editKuisionerId) {
        // Create new ID
        const nextId = kuisionerData.length > 0 
          ? Math.max(...kuisionerData.map(k => Number(k.kuisionerid || 0))) + 1 
          : 1;

        const payload = {
          kuisionerid: nextId,
          nama: kuisionerForm.nama,
          tahunid: Number(kuisionerForm.tahunid),
          jenisid: Number(kuisionerForm.jenisid),
          na: "N",
          kodeid: "SISFO",
          loginbuat: username,
          tanggalbuat: new Date().toISOString().split("T")[0],
          loginedit: username,
          tanggaledit: new Date(),
        };

        await setDoc(doc(db, "kuisioner", String(nextId)), payload);
        Swal.fire("Berhasil", "Master Kuisioner berhasil ditambahkan", "success");
      } else {
        const payload = {
          nama: kuisionerForm.nama,
          tahunid: Number(kuisionerForm.tahunid),
          jenisid: Number(kuisionerForm.jenisid),
          loginedit: username,
          tanggaledit: new Date(),
        };

        await updateDoc(doc(db, "kuisioner", editKuisionerId), payload);
        Swal.fire("Berhasil", "Master Kuisioner berhasil diperbarui", "success");
      }

      setShowKuisionerModal(false);
      resetKuisionerForm();
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal menyimpan data: " + error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const editKuisioner = (kuis) => {
    setEditKuisionerId(kuis.id);
    setKuisionerForm({
      nama: kuis.nama || "",
      tahunid: kuis.tahunid !== undefined ? String(kuis.tahunid) : "",
      jenisid: kuis.jenisid !== undefined ? String(kuis.jenisid) : "",
    });
    setShowKuisionerModal(true);
  };

  const toggleKuisionerStatus = async (kuis) => {
    const nextNa = kuis.na === "Y" ? "N" : "Y";

    // Optimistic local state update for instant, smooth response
    setKuisionerData(prev =>
      prev.map(k => k.id === kuis.id ? { ...k, na: nextNa } : k)
    );

    try {
      await updateDoc(doc(db, "kuisioner", kuis.id), {
        na: nextNa,
        loginedit: username,
        tanggaledit: new Date(),
      });
      Swal.fire({
        title: "Berhasil",
        text: `Status Kuisioner berhasil diubah`,
        icon: "success",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (error) {
      console.error(error);
      // Revert state on failure
      setKuisionerData(prev =>
        prev.map(k => k.id === kuis.id ? { ...k, na: kuis.na } : k)
      );
      Swal.fire("Error", "Gagal mengubah status: " + error.message, "error");
    }
  };

  // --- DUPLIKASI KUISIONER ---
  const duplicateKuisioner = async (kuis) => {
    try {
      setLoading(true);

      // 1. Get original details
      const detailSnap = await getDocs(collection(db, "daftar_kuisioner"));
      const originalDetails = detailSnap.docs
        .map(doc => doc.data())
        .filter(d => Number(d.kuisionerid) === Number(kuis.kuisionerid));

      // 2. Determine new TahunID based on PHP logic
      // Find max tahunid where na is 'N' (active)
      const activeYears = kuisionerData
        .filter(k => k.na === "N")
        .map(k => Number(k.tahunid));
      const maxTahun = activeYears.length > 0 ? Math.max(...activeYears) : Number(kuis.tahunid);

      let nextTahun = maxTahun;
      if (maxTahun % 2 === 0) {
        nextTahun = (Math.floor(maxTahun / 10) + 1) * 10 + 1;
      } else {
        nextTahun = Math.floor(maxTahun / 10) * 10 + 2;
      }

      const result = await Swal.fire({
        title: "Duplikasi Kuisioner?",
        text: `Salin kuisioner "${kuis.nama}"? Kode Tahun Akademik baru: ${nextTahun}`,
        icon: "question",
        showCancelButton: true,
        confirmButtonText: "Ya, Duplikat",
        cancelButtonText: "Batal",
      });

      if (!result.isConfirmed) return;

      // 3. Determine new Master ID
      const nextMasterId = kuisionerData.length > 0 
        ? Math.max(...kuisionerData.map(k => Number(k.kuisionerid || 0))) + 1 
        : 1;

      const masterPayload = {
        kuisionerid: nextMasterId,
        nama: `${kuis.nama} (Duplikat)`,
        tahunid: nextTahun,
        jenisid: Number(kuis.jenisid),
        na: "N",
        kodeid: "SISFO",
        loginbuat: username,
        tanggalbuat: new Date().toISOString().split("T")[0],
        loginedit: username,
        tanggaledit: new Date(),
      };

      // 4. Save new master
      await setDoc(doc(db, "kuisioner", String(nextMasterId)), masterPayload);

      // 5. Duplicate details
      const allDetailsSnap = await getDocs(collection(db, "daftar_kuisioner"));
      const allDetails = allDetailsSnap.docs.map(doc => doc.data());
      let nextDetailId = allDetails.length > 0
        ? Math.max(...allDetails.map(d => Number(d.daftarkuisionerid || 0))) + 1
        : 1;

      for (const d of originalDetails) {
        const detailPayload = {
          daftarkuisionerid: nextDetailId,
          kuisionerid: nextMasterId,
          urutan: Number(d.urutan || 0),
          nama: d.nama || "",
          jeniskelengkapanid: Number(d.jeniskelengkapanid || 0),
          periode: Number(d.periode || 0),
          tahapan: Number(d.tahapan || 0),
          na: "N",
          kodeid: "SISFO",
          loginbuat: username,
          tanggalbuat: new Date().toISOString().split("T")[0],
          loginedit: username,
          tanggaledit: new Date(),
        };

        await setDoc(doc(db, "daftar_kuisioner", String(nextDetailId)), detailPayload);
        nextDetailId++;
      }

      Swal.fire("Berhasil", "Kuisioner berhasil diduplikasi", "success");
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal menduplikasi: " + error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  // --- DETAIL CRUD HANDLERS ---
  const resetDetailForm = () => {
    setDetailForm({
      nama: "",
      jeniskelengkapanid: "",
      periode: "0",
      tahapan: "0",
    });
    setEditDetailId(null);
  };

  const handleDetailChange = (e) => {
    const { name, value } = e.target;
    setDetailForm(prev => ({ ...prev, [name]: value }));
  };

  const saveDetail = async () => {
    if (!detailForm.nama || !detailForm.jeniskelengkapanid) {
      return Swal.fire("Peringatan", "Nama Kuisioner dan Jenis Kelengkapan wajib diisi/dipilih", "warning");
    }

    try {
      setLoading(true);

      if (!editDetailId) {
        // Fetch all details to find global max ID
        const allDetailsSnap = await getDocs(collection(db, "daftar_kuisioner"));
        const allDetailsList = allDetailsSnap.docs.map(doc => doc.data());
        const nextId = allDetailsList.length > 0
          ? Math.max(...allDetailsList.map(d => Number(d.daftarkuisionerid || 0))) + 1
          : 1;

        const payload = {
          daftarkuisionerid: nextId,
          kuisionerid: Number(selectedKuisionerId),
          urutan: details.length + 1,
          nama: detailForm.nama,
          jeniskelengkapanid: Number(detailForm.jeniskelengkapanid),
          periode: Number(detailForm.periode),
          tahapan: Number(detailForm.tahapan),
          na: "N",
          kodeid: "SISFO",
          loginbuat: username,
          tanggalbuat: new Date().toISOString().split("T")[0],
          loginedit: username,
          tanggaledit: new Date(),
        };

        await setDoc(doc(db, "daftar_kuisioner", String(nextId)), payload);
        Swal.fire("Berhasil", "Detail Kuisioner berhasil ditambahkan", "success");
      } else {
        const payload = {
          nama: detailForm.nama,
          jeniskelengkapanid: Number(detailForm.jeniskelengkapanid),
          periode: Number(detailForm.periode),
          tahapan: Number(detailForm.tahapan),
          loginedit: username,
          tanggaledit: new Date(),
        };

        await updateDoc(doc(db, "daftar_kuisioner", editDetailId), payload);
        Swal.fire("Berhasil", "Detail Kuisioner berhasil diperbarui", "success");
      }

      setShowDetailModal(false);
      resetDetailForm();
      loadDetails(selectedKuisionerId);
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal menyimpan rincian: " + error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const editDetail = (det) => {
    setEditDetailId(det.id);
    setDetailForm({
      nama: det.nama || "",
      jeniskelengkapanid: det.jeniskelengkapanid !== undefined ? String(det.jeniskelengkapanid) : "",
      periode: det.periode !== undefined ? String(det.periode) : "0",
      tahapan: det.tahapan !== undefined ? String(det.tahapan) : "0",
    });
    setShowDetailModal(true);
  };

  const toggleDetailStatus = async (det) => {
    const nextNa = det.na === "Y" ? "N" : "Y";

    // Optimistic local state update for instant, smooth response
    setDetails(prev =>
      prev.map(d => d.id === det.id ? { ...d, na: nextNa } : d)
    );

    try {
      await updateDoc(doc(db, "daftar_kuisioner", det.id), {
        na: nextNa,
        loginedit: username,
        tanggaledit: new Date(),
      });
      Swal.fire({
        title: "Berhasil",
        text: `Status rincian berhasil diubah`,
        icon: "success",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (error) {
      console.error(error);
      // Revert state on failure
      setDetails(prev =>
        prev.map(d => d.id === det.id ? { ...d, na: det.na } : d)
      );
      Swal.fire("Error", "Gagal mengubah status: " + error.message, "error");
    }
  };

  // --- REORDER HANDLERS ---
  const handleMoveUp = async (item) => {
    const currentUrutan = Number(item.urutan);
    if (currentUrutan <= 1) return;

    const sortedList = [...details].sort((a, b) => Number(a.urutan) - Number(b.urutan));
    const prevItem = sortedList.find(d => Number(d.urutan) === currentUrutan - 1);
    if (!prevItem) return;

    // Optimistic swap for instant re-ordering transition
    setDetails(prev => {
      const swapped = prev.map(d => {
        if (d.id === item.id) return { ...d, urutan: currentUrutan - 1 };
        if (d.id === prevItem.id) return { ...d, urutan: currentUrutan };
        return d;
      });
      return swapped.sort((a, b) => Number(a.urutan) - Number(b.urutan));
    });

    try {
      await updateDoc(doc(db, "daftar_kuisioner", item.id), { urutan: currentUrutan - 1 });
      await updateDoc(doc(db, "daftar_kuisioner", prevItem.id), { urutan: currentUrutan });
    } catch (error) {
      console.error(error);
      // Revert state on failure
      setDetails(prev => {
        const reverted = prev.map(d => {
          if (d.id === item.id) return { ...d, urutan: currentUrutan };
          if (d.id === prevItem.id) return { ...d, urutan: currentUrutan - 1 };
          return d;
        });
        return reverted.sort((a, b) => Number(a.urutan) - Number(b.urutan));
      });
      Swal.fire("Error", "Gagal merubah urutan: " + error.message, "error");
    }
  };

  const handleMoveDown = async (item) => {
    const currentUrutan = Number(item.urutan);
    if (currentUrutan >= details.length) return;

    const sortedList = [...details].sort((a, b) => Number(a.urutan) - Number(b.urutan));
    const nextItem = sortedList.find(d => Number(d.urutan) === currentUrutan + 1);
    if (!nextItem) return;

    // Optimistic swap for instant re-ordering transition
    setDetails(prev => {
      const swapped = prev.map(d => {
        if (d.id === item.id) return { ...d, urutan: currentUrutan + 1 };
        if (d.id === nextItem.id) return { ...d, urutan: currentUrutan };
        return d;
      });
      return swapped.sort((a, b) => Number(a.urutan) - Number(b.urutan));
    });

    try {
      await updateDoc(doc(db, "daftar_kuisioner", item.id), { urutan: currentUrutan + 1 });
      await updateDoc(doc(db, "daftar_kuisioner", nextItem.id), { urutan: currentUrutan });
    } catch (error) {
      console.error(error);
      // Revert state on failure
      setDetails(prev => {
        const reverted = prev.map(d => {
          if (d.id === item.id) return { ...d, urutan: currentUrutan };
          if (d.id === nextItem.id) return { ...d, urutan: currentUrutan + 1 };
          return d;
        });
        return reverted.sort((a, b) => Number(a.urutan) - Number(b.urutan));
      });
      Swal.fire("Error", "Gagal merubah urutan: " + error.message, "error");
    }
  };

  // --- FILTERS ---
  const getJenisName = (jenisid) => {
    const found = jenisList.find(j => Number(j.jenisid) === Number(jenisid));
    if (!found) return `Jenis ID ${jenisid}`;

    let rincianText = "";
    if (found.rincian) {
      if (typeof found.rincian === "string") {
        rincianText = found.rincian;
      } else if (found.rincian.seconds !== undefined) {
        const date = new Date(found.rincian.seconds * 1000);
        rincianText = date.toLocaleDateString("id-ID");
      }
    }
    return rincianText ? `${found.nama} (${rincianText})` : found.nama;
  };

  const getKelengkapanName = (kelid) => {
    const found = kelengkapanList.find(k => Number(k.jeniskelengkapanid) === Number(kelid));
    return found ? found.nama : "-";
  };

  const filteredKuisioner = kuisionerData.filter(k => {
    const name = String(k.nama || "").toLowerCase();
    const queryStr = searchKuisioner.toLowerCase();
    return name.includes(queryStr);
  });

  const filteredDetails = details.filter(d => {
    const name = String(d.nama || "").toLowerCase();
    const queryStr = searchDetail.toLowerCase();
    return name.includes(queryStr);
  });

  return (
    <div className="container-fluid">
      <h1 className="mb-4 fs-3">
        <i className="fa fa-home me-2"></i> Data Kuisioner <b><i>Evaluasi Unipdu</i></b>
      </h1>

      {loading && (
        <div className="alert alert-info py-2" role="status">
          Memproses data... Mohon tunggu.
        </div>
      )}

      <div className="row">
        {/* MASTER KUISIONER */}
        <div className="col-12 mb-4">
          <div className="card shadow-sm border-0">
            <div className="card-header bg-white d-flex justify-content-between align-items-center py-3">
              <h5 className="mb-0 text-dark">Master Kuisioner</h5>
              <button
                className="btn btn-info btn-sm text-white"
                onClick={() => {
                  resetKuisionerForm();
                  setShowKuisionerModal(true);
                }}
              >
                <i className="fa fa-plus me-1"></i> Tambah
              </button>
            </div>
            <div className="card-body">
              <div className="mb-3 w-25" style={{ minWidth: "200px" }}>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Cari kuisioner..."
                  value={searchKuisioner}
                  onChange={(e) => setSearchKuisioner(e.target.value)}
                />
              </div>

              <div className="table-responsive">
                <table className="table table-bordered table-striped table-hover align-middle">
                  <thead className="table-dark">
                    <tr>
                      <th width="50">No</th>
                      <th>Kuisioner</th>
                      <th>TahunID</th>
                      <th>Jenis Penilaian</th>
                      <th>Rincian</th>
                      <th width="120">Status</th>
                      <th width="120">Duplikat</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredKuisioner.length === 0 ? (
                      <tr>
                        <td colSpan="7" className="text-center">
                          Belum ada data kuisioner
                        </td>
                      </tr>
                    ) : (
                      filteredKuisioner.map((kuis, index) => {
                        const isSelected = selectedKuisionerId === kuis.kuisionerid;
                        return (
                          <tr
                            key={kuis.id}
                            className={isSelected ? "table-light fw-medium border-primary" : ""}
                          >
                            <td>{index + 1}</td>
                            <td>
                              <button
                                className="btn btn-primary btn-xs me-2"
                                onClick={() => editKuisioner(kuis)}
                                style={{ padding: "0.2rem 0.4rem", fontSize: "0.75rem" }}
                              >
                                <i className="fa fa-edit"></i>
                              </button>
                              {kuis.nama}
                            </td>
                            <td>{kuis.tahunid}</td>
                            <td>{getJenisName(kuis.jenisid)}</td>
                            <td>
                              <button
                                className={`btn btn-xs ${isSelected ? "btn-success" : "btn-info text-white"}`}
                                onClick={() => {
                                  setSelectedKuisionerId(kuis.kuisionerid);
                                  setSelectedKuisionerNama(kuis.nama);
                                  loadDetails(kuis.kuisionerid);
                                }}
                                style={{ padding: "0.2rem 0.4rem", fontSize: "0.75rem" }}
                              >
                                <i className="fa fa-paper-plane me-1"></i> Lihat
                              </button>
                            </td>
                            <td>
                              <button
                                className={`btn btn-xs ${kuis.na === "Y" ? "btn-danger" : "btn-success"}`}
                                onClick={() => toggleKuisionerStatus(kuis)}
                                title={kuis.na === "Y" ? "Klik untuk mengaktifkan" : "Klik untuk menonaktifkan"}
                                style={{ padding: "0.2rem 0.4rem", fontSize: "0.75rem" }}
                              >
                                <i className={`fa ${kuis.na === "Y" ? "fa-eye-slash" : "fa-eye"} me-1`}></i>
                                {kuis.na === "Y" ? "Tidak" : "Aktif"}
                              </button>
                            </td>
                            <td>
                              <button
                                className="btn btn-primary btn-xs"
                                onClick={() => duplicateKuisioner(kuis)}
                                style={{ padding: "0.2rem 0.4rem", fontSize: "0.75rem" }}
                              >
                                <i className="fa fa-paste me-1"></i> Duplikasi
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

        {/* DETAIL KUISIONER */}
        {selectedKuisionerId && (
          <div className="col-12 mb-4">
            <div className="card shadow-sm border-0">
              <div className="card-header bg-white d-flex justify-content-between align-items-center py-3">
                <h5 className="mb-0 text-dark">
                  Daftar Detail Kuisioner untuk "{selectedKuisionerNama}"
                </h5>
                <button
                  className="btn btn-info btn-sm text-white"
                  onClick={() => {
                    resetDetailForm();
                    setShowDetailModal(true);
                  }}
                >
                  <i className="fa fa-plus me-1"></i> Tambah
                </button>
              </div>
              <div className="card-body">
                <div className="mb-3 w-25" style={{ minWidth: "200px" }}>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    placeholder="Cari rincian..."
                    value={searchDetail}
                    onChange={(e) => setSearchDetail(e.target.value)}
                  />
                </div>

                <div className="table-responsive">
                  <table className="table table-bordered table-striped table-hover align-middle">
                    <thead className="table-dark">
                      <tr>
                        <th width="50">No</th>
                        <th width="100">Urutan</th>
                        <th>Nama</th>
                        <th>Periode</th>
                        <th width="120">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDetails.length === 0 ? (
                        <tr>
                          <td colSpan="5" className="text-center">
                            Belum ada rincian untuk kuisioner ini
                          </td>
                        </tr>
                      ) : (
                        filteredDetails.map((det, index) => {
                          let periodLabel = "-";
                          if (String(det.periode) === "1") periodLabel = "Sekali";
                          if (String(det.periode) === "2") periodLabel = `Bertahap (${det.tahapan}x)`;

                          return (
                            <tr key={det.id}>
                              <td>{index + 1}</td>
                              <td>
                                <a
                                  href="javascript:void(0)"
                                  className="me-2 text-decoration-none"
                                  onClick={() => handleMoveUp(det)}
                                >
                                  <i className="fa fa-arrow-up"></i>
                                </a>
                                <a
                                  href="javascript:void(0)"
                                  className="text-decoration-none"
                                  onClick={() => handleMoveDown(det)}
                                >
                                  <i className="fa fa-arrow-down"></i>
                                </a>
                              </td>
                              <td>
                                <button
                                  className="btn btn-primary btn-xs me-2"
                                  onClick={() => editDetail(det)}
                                  style={{ padding: "0.2rem 0.4rem", fontSize: "0.75rem" }}
                                >
                                  Edit
                                </button>
                                <span className="fw-medium">{det.nama}</span>
                                <div className="text-muted small mt-1">
                                  <i className="fa fa-tag me-1"></i>
                                  {getKelengkapanName(det.jeniskelengkapanid)}
                                </div>
                              </td>
                              <td>{periodLabel}</td>
                              <td>
                                <button
                                  className={`btn btn-xs ${det.na === "Y" ? "btn-danger" : "btn-success"}`}
                                  onClick={() => toggleDetailStatus(det)}
                                  style={{ padding: "0.2rem 0.4rem", fontSize: "0.75rem" }}
                                >
                                  {det.na === "Y" ? "Tidak" : "Aktif"}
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
        )}
      </div>

      {/* MODAL MASTER KUISIONER */}
      {showKuisionerModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header admin-modal-header text-white">
                <h5 className="modal-title">
                  {editKuisionerId ? "Edit Master Kuisioner" : "Tambah Master Kuisioner"}
                </h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => {
                    setShowKuisionerModal(false);
                    resetKuisionerForm();
                  }}
                ></button>
              </div>
              <div className="modal-body">
                <div className="row">
                  <div className="col-12 mb-3">
                    <label className="form-label">Nama Master Kuisioner</label>
                    <input
                      type="text"
                      name="nama"
                      className="form-control"
                      value={kuisionerForm.nama}
                      onChange={handleKuisionerChange}
                      placeholder="Nama Kuisioner"
                    />
                  </div>
                  <div className="col-md-6 mb-3">
                    <label className="form-label">Tahun Akademik</label>
                    <input
                      type="number"
                      name="tahunid"
                      className="form-control"
                      value={kuisionerForm.tahunid}
                      onChange={handleKuisionerChange}
                      placeholder="Contoh: 20242"
                    />
                  </div>
                  <div className="col-md-6 mb-3">
                    <label className="form-label">Jenis Penilaian</label>
                    <select
                      name="jenisid"
                      className="form-select"
                      value={kuisionerForm.jenisid}
                      onChange={handleKuisionerChange}
                    >
                      <option value="">-- Pilih Jenis --</option>
                      {jenisList.map(j => {
                        let rincianText = "";
                        if (j.rincian) {
                          if (typeof j.rincian === "string") {
                            rincianText = j.rincian;
                          } else if (j.rincian.seconds !== undefined) {
                            const date = new Date(j.rincian.seconds * 1000);
                            rincianText = date.toLocaleDateString("id-ID");
                          }
                        }
                        return (
                          <option key={j.id} value={j.jenisid}>
                            {j.nama}{rincianText ? ` - ${rincianText}` : ""}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    setShowKuisionerModal(false);
                    resetKuisionerForm();
                  }}
                >
                  Batal
                </button>
                <button className="btn btn-success" onClick={saveKuisioner}>
                  Simpan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DETAIL KUISIONER */}
      {showDetailModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header admin-modal-header text-white">
                <h5 className="modal-title">
                  {editDetailId ? "Edit Detail Kuisioner" : "Tambah Detail Kuisioner"}
                </h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => {
                    setShowDetailModal(false);
                    resetDetailForm();
                  }}
                ></button>
              </div>
              <div className="modal-body">
                <div className="row">
                  <div className="col-12 mb-3">
                    <label className="form-label">Nama Kuisioner</label>
                    <input
                      type="text"
                      name="nama"
                      className="form-control"
                      value={detailForm.nama}
                      onChange={handleDetailChange}
                      placeholder="Nama Rincian Pertanyaan Kuisioner"
                    />
                  </div>
                  <div className="col-md-4 mb-3">
                    <label className="form-label">Jenis Kelengkapan</label>
                    <select
                      name="jeniskelengkapanid"
                      className="form-select"
                      value={detailForm.jeniskelengkapanid}
                      onChange={handleDetailChange}
                    >
                      <option value="">-- Pilih Kelengkapan --</option>
                      {kelengkapanList.map(k => (
                        <option key={k.id} value={String(k.jeniskelengkapanid)}>
                          {k.nama}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-4 mb-3">
                    <label className="form-label">Periode</label>
                    <select
                      name="periode"
                      className="form-select"
                      value={detailForm.periode}
                      onChange={handleDetailChange}
                    >
                      <option value="0">-</option>
                      <option value="1">Sekali</option>
                      <option value="2">Bertahap</option>
                    </select>
                  </div>
                  <div className="col-md-4 mb-3">
                    <label className="form-label">Tahapan</label>
                    <select
                      name="tahapan"
                      className="form-select"
                      value={detailForm.tahapan}
                      onChange={handleDetailChange}
                    >
                      <option value="0">-</option>
                      <option value="2">2 Kali</option>
                      <option value="4">4 Kali</option>
                      <option value="6">6 Kali</option>
                      <option value="8">8 Kali</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    setShowDetailModal(false);
                    resetDetailForm();
                  }}
                >
                  Batal
                </button>
                <button className="btn btn-success" onClick={saveDetail}>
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
