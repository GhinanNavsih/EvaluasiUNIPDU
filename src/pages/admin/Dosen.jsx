import { useEffect, useState } from "react";
import { collection, getDocs, updateDoc, doc } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";

export default function Dosen() {
  const currentUser = JSON.parse(localStorage.getItem("adminUser")) || {};
  const isSuperAdmin = Number(currentUser.levelid) === 0;
  const username = currentUser.username || "admin";

  const [dosenData, setDosenData] = useState([]);
  const [prodiList, setProdiList] = useState([]);
  const [loading, setLoading] = useState(false);

  // Search and Pagination states
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const loadData = async () => {
    try {
      setLoading(true);
      // Fetch Prodi for mapping homebase name
      const pSnap = await getDocs(collection(db, "prodi"));
      const pData = pSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      setProdiList(pData);

      // Fetch Dosen
      const dSnap = await getDocs(collection(db, "dosen"));
      const dData = dSnap.docs
        .map(doc => ({ ...doc.data(), id: doc.id }))
        .filter(d => d.kodeid === "SISFO");
      
      // Sort by login ASC (coerced to string for comparison)
      dData.sort((a, b) => String(a.login || "").localeCompare(String(b.login || "")));
      setDosenData(dData);
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal memuat data dosen: " + error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const getProdiName = (homebaseId) => {
    const found = prodiList.find(p => Number(p.prodiid) === Number(homebaseId));
    return found ? found.nama : "-";
  };

  const toggleDosenStatus = async (dosenItem) => {
    if (!isSuperAdmin) return;
    const nextNa = dosenItem.na === "Y" ? "N" : "Y";

    // Optimistic UI Update: update state instantly
    setDosenData(prev =>
      prev.map(d => d.id === dosenItem.id ? { ...d, na: nextNa } : d)
    );

    try {
      await updateDoc(doc(db, "dosen", dosenItem.id), {
        na: nextNa,
        loginedit: username,
        tanggaledit: new Date(),
      });
      
      Swal.fire({
        title: "Berhasil",
        text: "Status dosen berhasil diubah",
        icon: "success",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (error) {
      console.error(error);
      // Revert state on error
      setDosenData(prev =>
        prev.map(d => d.id === dosenItem.id ? { ...d, na: dosenItem.na } : d)
      );
      Swal.fire("Error", "Gagal mengubah status: " + error.message, "error");
    }
  };

  // --- FILTER & PAGINATION ---
  const filteredDosen = dosenData.filter(d => {
    const name = String(d.nama || "").toLowerCase();
    const nipy = String(d.nipy || "").toLowerCase();
    const nidn = String(d.nidn || "").toLowerCase();
    const query = search.toLowerCase();
    return name.includes(query) || nipy.includes(query) || nidn.includes(query);
  });

  const totalPages = Math.ceil(filteredDosen.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = filteredDosen.slice(indexOfFirstItem, indexOfLastItem);

  const handlePageChange = (pageNumber) => {
    if (pageNumber >= 1 && pageNumber <= totalPages) {
      setCurrentPage(pageNumber);
      window.scrollTo({
        top: 0,
        behavior: "smooth",
      });
    }
  };

  // Reset page to 1 when search query changes
  const handleSearchChange = (e) => {
    setSearch(e.target.value);
    setCurrentPage(1);
  };

  const renderPagination = () => {
    const pageRange = [];
    const delta = 2;

    for (let i = 1; i <= totalPages; i++) {
      if (
        i === 1 ||
        i === totalPages ||
        (i >= currentPage - delta && i <= currentPage + delta)
      ) {
        pageRange.push(i);
      } else if (
        (i === currentPage - delta - 1 && i > 1) ||
        (i === currentPage + delta + 1 && i < totalPages)
      ) {
        pageRange.push("...");
      }
    }
    return pageRange;
  };

  return (
    <div className="container-fluid">
      <h1 className="mb-4 fs-3">
        Data Dosen <b><i>Evaluasi Unipdu</i></b>
      </h1>

      {loading && (
        <div className="alert alert-info py-2" role="status">
          Memproses data... Mohon tunggu.
        </div>
      )}

      <div className="card shadow-sm border-0">
        <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center">
          <h5 className="mb-0 text-dark">Data Dosen</h5>
          <div className="w-25" style={{ minWidth: "200px" }}>
            <input
              type="text"
              className="form-control form-control-sm"
              placeholder="Cari NIPY, NIDN atau nama..."
              value={search}
              onChange={handleSearchChange}
            />
          </div>
        </div>

        <div className="card-body">
          <div className="table-responsive">
            <table className="table table-bordered table-striped table-hover align-middle">
              <thead className="table-dark">
                <tr>
                  <th width="50">No</th>
                  <th>NIPY (NIDN)</th>
                  <th>Nama (HomeBase)</th>
                  {isSuperAdmin && <th width="120">Status</th>}
                </tr>
              </thead>
              <tbody>
                {currentItems.length === 0 ? (
                  <tr>
                    <td colSpan={isSuperAdmin ? 4 : 3} className="text-center">
                      Belum ada data dosen
                    </td>
                  </tr>
                ) : (
                  currentItems.map((dosenVal, index) => {
                    const globalIndex = indexOfFirstItem + index + 1;
                    return (
                      <tr key={dosenVal.id}>
                        <td>{globalIndex}</td>
                        <td>
                          {dosenVal.nipy} <small className="text-muted">({dosenVal.nidn || "-"})</small>
                        </td>
                        <td>
                          <span className="fw-medium">{dosenVal.nama}</span>{" "}
                          <small className="text-muted">({getProdiName(dosenVal.homebase)})</small>
                        </td>
                        {isSuperAdmin && (
                          <td>
                            <button
                              className={`btn btn-xs ${dosenVal.na === "Y" ? "btn-danger" : "btn-success"}`}
                              onClick={() => toggleDosenStatus(dosenVal)}
                              style={{ padding: "0.2rem 0.4rem", fontSize: "0.75rem" }}
                            >
                              <i className={`fa ${dosenVal.na === "Y" ? "fa-eye-slash" : "fa-eye"} me-1`}></i>
                              {dosenVal.na === "Y" ? "Tidak" : "Aktif"}
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* PAGINATION FOOTER */}
        {totalPages > 1 && (
          <div className="card-footer bg-white d-flex justify-content-center py-3">
            <nav aria-label="Page navigation">
              <ul className="pagination pagination-sm mb-0">
                {/* First Page */}
                <li className={`page-item ${currentPage === 1 ? "disabled" : ""}`}>
                  <button className="page-link" onClick={() => handlePageChange(1)}>
                    First
                  </button>
                </li>
                {/* Prev Page */}
                <li className={`page-item ${currentPage === 1 ? "disabled" : ""}`}>
                  <button className="page-link" onClick={() => handlePageChange(currentPage - 1)}>
                    Prev
                  </button>
                </li>
                
                {/* Page Number Items */}
                {renderPagination().map((page, index) => {
                  if (page === "...") {
                    return (
                      <li key={`ellipsis-${index}`} className="page-item disabled">
                        <span className="page-link">...</span>
                      </li>
                    );
                  }
                  return (
                    <li key={page} className={`page-item ${currentPage === page ? "active" : ""}`}>
                      <button className="page-link" onClick={() => handlePageChange(page)}>
                        {page}
                      </button>
                    </li>
                  );
                })}

                {/* Next Page */}
                <li className={`page-item ${currentPage === totalPages ? "disabled" : ""}`}>
                  <button className="page-link" onClick={() => handlePageChange(currentPage + 1)}>
                    Next
                  </button>
                </li>
                {/* Last Page */}
                <li className={`page-item ${currentPage === totalPages ? "disabled" : ""}`}>
                  <button className="page-link" onClick={() => handlePageChange(totalPages)}>
                    Last
                  </button>
                </li>
              </ul>
            </nav>
          </div>
        )}
      </div>
    </div>
  );
}
