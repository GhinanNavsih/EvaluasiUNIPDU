import { useEffect, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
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
            <div className="card-header bg-white py-3">
              <h5 className="mb-0 text-dark">Daftar Fakultas</h5>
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
                            <td>{fak.fakultasid}</td>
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
                              <span className={`badge ${fak.na === "Y" ? "bg-danger" : "bg-success"}`}>
                                {fak.na === "Y" ? "Tidak Aktif" : "Aktif"}
                              </span>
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
              <div className="card-header bg-white py-3">
                <h5 className="mb-0 text-dark">
                  Daftar Program Studi untuk "{selectedFakultasNama}"
                </h5>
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
                        <th>Akreditasi</th>
                        <th width="120">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredProdi.length === 0 ? (
                        <tr>
                          <td colSpan="5" className="text-center">
                            Belum ada program studi di fakultas ini
                          </td>
                        </tr>
                      ) : (
                        filteredProdi.map((prod, index) => {
                          return (
                            <tr key={prod.id}>
                              <td>{index + 1}</td>
                              <td>{prod.prodiid}</td>
                              <td>
                                <span className="fw-medium">{prod.nama}</span>
                                {prod.gelar && (
                                  <span className="text-muted ms-2">({prod.gelar})</span>
                                )}
                              </td>
                              <td>{prod.akreditasi || "-"}</td>
                              <td>
                                <span className={`badge ${prod.na === "Y" ? "bg-danger" : "bg-success"}`}>
                                  {prod.na === "Y" ? "Tidak Aktif" : "Aktif"}
                                </span>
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
    </div>
  );
}
