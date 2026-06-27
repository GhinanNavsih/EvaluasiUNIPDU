import { useEffect, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";
import * as XLSX from "xlsx";

export default function Laporan() {
  const user = JSON.parse(localStorage.getItem("adminUser"));
  const isAllowedFinance = Number(user?.levelid || 0) < 3;

  // View state: 'summary', 'detailreg', or 'detaildaftar'
  const [view, setView] = useState("summary");
  const [selectedProdiId, setSelectedProdiId] = useState("");
  const [selectedProdiName, setSelectedProdiName] = useState("");

  const [students, setStudents] = useState([]);
  const [prodi, setProdi] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [fakultas, setFakultas] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const loadData = async () => {
    try {
      setLoading(true);

      // 1. Fetch PMB periods (where laporan !== 'Y')
      const periodSnap = await getDocs(collection(db, "pmbperiod"));
      const periodData = periodSnap.docs
        .map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }))
        .filter((p) => p.laporan !== "Y");
      
      // Sort periods by pmbperiodid ascending
      periodData.sort((a, b) => String(a.pmbperiodid || "").localeCompare(String(b.pmbperiodid || "")));
      setPeriods(periodData);

      const activePeriodIds = periodData.map((p) => String(p.pmbperiodid || p.id));

      // 2. Fetch PMB students (where kodeid === 'SISFO', and na === 'N')
      const pmbSnap = await getDocs(collection(db, "pmb"));
      const pmbData = pmbSnap.docs
        .map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }))
        .filter(
          (student) =>
            student.kodeid === "SISFO" &&
            (student.na || "N") !== "Y"
        );
      setStudents(pmbData);

      // 3. Fetch Prodi (where na === 'N')
      const prodiSnap = await getDocs(collection(db, "prodi"));
      const prodiData = prodiSnap.docs
        .map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }))
        .filter((p) => (p.na || "N") !== "Y");
      
      // Sort by prodiid ASC
      prodiData.sort((a, b) => Number(a.prodiid || 0) - Number(b.prodiid || 0));
      setProdi(prodiData);

      // 4. Fetch Fakultas (where na === 'N')
      const fakSnap = await getDocs(collection(db, "fakultas"));
      const fakData = fakSnap.docs
        .map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }))
        .filter((f) => (f.na || "N") !== "Y");
      
      // Sort by fakultasid ASC
      fakData.sort((a, b) => Number(a.fakultasid || 0) - Number(b.fakultasid || 0));
      setFakultas(fakData);

    } catch (error) {
      console.error("Gagal memuat data laporan:", error);
      Swal.fire("Error", "Gagal memuat data laporan: " + error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Utility to format Rupiah
  const formatRupiah = (number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      minimumFractionDigits: 0,
    }).format(number || 0);
  };

  // Active period string IDs helper
  const activePeriodIds = periods.map((p) => String(p.pmbperiodid || p.id));

  // Summary computations
  const currentPeriodStudents = students.filter((s) => activePeriodIds.includes(String(s.pmbperiodid)));
  const JTotalMhs = currentPeriodStudents.length;
  const JTotalReg = currentPeriodStudents.filter(
    (s) => Number(s.totalbayar || 0) > 0
  ).length;
  const BelumHer = currentPeriodStudents.filter(
    (s) => Number(s.totalbayar || 0) <= 0
  ).length;
  const Persen = JTotalMhs > 0 ? Math.round((JTotalReg / JTotalMhs) * 100) : 0;
  const JTotalBayar = currentPeriodStudents
    .filter((s) => Number(s.totalbayar || 0) > 0)
    .reduce((sum, s) => sum + Number(s.totalbayar || 0), 0);

  // Grouped Prodi Helpers
  const getProdisInFakultas = (fakId) => {
    return prodi.filter((p) => String(p.fakultasid) === String(fakId));
  };

  const classifiedProdiIds = new Set();
  fakultas.forEach((fak) => {
    prodi.forEach((p) => {
      if (String(p.fakultasid) === String(fak.fakultasid || fak.id)) {
        classifiedProdiIds.add(p.id || p.prodiid);
      }
    });
  });
  const unclassifiedProdis = prodi.filter((p) => !classifiedProdiIds.has(p.id || p.prodiid));

  // Export summary table to Excel (with grouped layout)
  const handleExportSummaryExcel = () => {
    const headers = ["Fakultas / Program Studi", "Kode", "Nama"];
    periods.forEach((p) => {
      headers.push(p.nama || p.pmbperiodid);
    });
    headers.push("Total Pendaftar", "Registrasi (FIX)", "Belum Registrasi");
    if (isAllowedFinance) {
      headers.push("Total Heregistrasi");
    }

    const rows = [];

    const addGroupToRows = (groupName, prodiList) => {
      if (prodiList.length === 0) return;

      // Group Header row
      const headerRow = [groupName, "", ""];
      periods.forEach(() => headerRow.push(""));
      headerRow.push("", "", "");
      if (isAllowedFinance) headerRow.push("");
      rows.push(headerRow);

      const subtotalPeriods = periods.map(() => 0);
      let subtotalTotal = 0;
      let subtotalReg = 0;
      let subtotalBayar = 0;

      prodiList.forEach((p) => {
        const prodiId = String(p.prodiid || p.id);
        const prodiStudents = students.filter((s) => String(s.pilihan1) === prodiId);
        
        const row = ["", prodiId, p.nama];
        let rowTotal = 0;
        let rowReg = 0;
        let rowBayar = 0;

        periods.forEach((prd, idx) => {
          const pStudents = prodiStudents.filter((s) => String(s.pmbperiodid) === String(prd.pmbperiodid));
          const pDaftar = pStudents.length;
          const pReg = pStudents.filter((s) => Number(s.totalbayar || 0) > 0).length;
          const pBayar = pStudents.filter((s) => Number(s.totalbayar || 0) > 0).reduce((sum, s) => sum + Number(s.totalbayar || 0), 0);

          rowTotal += pDaftar;
          rowReg += pReg;
          rowBayar += pBayar;

          subtotalPeriods[idx] += pDaftar;
          row.push(pDaftar);
        });

        row.push(rowTotal);
        row.push(rowReg);
        row.push(rowTotal - rowReg);
        if (isAllowedFinance) {
          row.push(rowBayar);
        }

        subtotalTotal += rowTotal;
        subtotalReg += rowReg;
        subtotalBayar += rowBayar;

        rows.push(row);
      });

      // Subtotal row
      const subtotalRow = [`SUBTOTAL ${groupName}`, "", ""];
      subtotalPeriods.forEach((val) => subtotalRow.push(val));
      subtotalRow.push(subtotalTotal, subtotalReg, subtotalTotal - subtotalReg);
      if (isAllowedFinance) {
        subtotalRow.push(subtotalBayar);
      }
      rows.push(subtotalRow);
    };

    // 1. Add faculties and their prodi
    fakultas.forEach((fak) => {
      const prodis = getProdisInFakultas(fak.fakultasid || fak.id);
      addGroupToRows(fak.nama.toUpperCase(), prodis);
    });

    // 2. Add unclassified
    addGroupToRows("LAINNYA / TANPA FAKULTAS", unclassifiedProdis);

    // 3. Add Grand Total row
    const grandTotalRow = ["TOTAL KESELURUHAN", "", ""];
    periods.forEach((prd) => {
      const periodTotal = students.filter((s) => String(s.pmbperiodid) === String(prd.pmbperiodid)).length;
      grandTotalRow.push(periodTotal);
    });
    grandTotalRow.push(JTotalMhs, JTotalReg, BelumHer);
    if (isAllowedFinance) {
      grandTotalRow.push(JTotalBayar);
    }
    rows.push(grandTotalRow);

    const sheetData = [headers, ...rows];
    const ws = XLSX.utils.aoa_to_sheet(sheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Rangkuman PMB");
    XLSX.writeFile(wb, "Laporan_Rangkuman_Pendaftaran_PMB.xlsx");
  };

  // Export detail table to Excel
  const handleExportDetailExcel = (data, fileName) => {
    const rows = data.map((s, index) => {
      const pPeriod = periods.find((p) => String(p.pmbperiodid) === String(s.pmbperiodid));
      const pProdi = prodi.find((p) => String(p.prodiid || p.id) === String(s.pilihan1));
      
      const record = {
        "No": index + 1,
        "PMBID": s.pmbid || s.id || "",
        "NIM": s.mhswid || "",
        "Nama Mahasiswa": s.nama || "",
        "Telepon": s.telepon || "",
        "Email": s.email || "",
        "Asal Sekolah": s.asalsekolah || "",
        "Alamat": s.alamat || "",
        "Program Studi": pProdi ? pProdi.nama : s.pilihan1 || "",
        "Periode": pPeriod ? pPeriod.nama : s.pmbperiodid || "",
      };

      if (isAllowedFinance) {
        record["Total Bayar"] = Number(s.totalbayar || 0);
      }

      return record;
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Daftar Mahasiswa");
    XLSX.writeFile(wb, `${fileName}.xlsx`);
  };

  if (loading) {
    return (
      <div className="d-flex flex-column justify-content-center align-items-center py-5" style={{ minHeight: "300px" }}>
        <div className="spinner-border text-danger" role="status" style={{ width: "3rem", height: "3rem" }}>
          <span className="visually-hidden">Loading...</span>
        </div>
        <p className="mt-3 text-muted fw-semibold">Memuat data laporan...</p>
      </div>
    );
  }

  if (view === "summary") {
    return (
      <div className="container-fluid py-2">
        {/* Header Section */}
        <div className="row mb-3">
          <div className="col-12">
            <h1 className="fs-3 fw-bold text-dark d-flex align-items-center">
              <i className="fa-solid fa-home text-danger me-2"></i>
              Data Mahasiswa Baru <b className="ms-1 text-danger"><i>PMB Unipdu</i></b>
            </h1>
          </div>
        </div>

        {/* Dashboard Statistics Cards */}
        <div className="row g-4 mb-4">
          {/* Card 1: Pendaftar */}
          <div className="col-12 col-md-6 col-lg-3">
            <div 
              className="card border-0 shadow-sm text-white h-100" 
              style={{ 
                background: "linear-gradient(135deg, #1e3c72 0%, #2a5298 100%)",
                transition: "transform 0.2s, box-shadow 0.2s",
                borderRadius: "12px",
                cursor: "default"
              }}
              onMouseOver={(e) => {
                e.currentTarget.style.transform = "translateY(-4px)";
                e.currentTarget.style.boxShadow = "0 8px 20px rgba(30, 60, 114, 0.3)";
              }}
              onMouseOut={(e) => {
                e.currentTarget.style.transform = "translateY(0)";
                e.currentTarget.style.boxShadow = "none";
              }}
            >
              <div className="card-body d-flex align-items-center justify-content-between p-4">
                <div>
                  <h6 className="card-subtitle mb-1 text-white-50 text-uppercase fw-semibold" style={{ fontSize: '11px', letterSpacing: '0.5px' }}>
                    Mahasiswa Pendaftar
                  </h6>
                  <h2 className="card-title mb-0 fw-bold">{JTotalMhs}</h2>
                  <small className="text-white-50">Aktif di gelombang terpilih</small>
                </div>
                <div className="rounded-circle d-flex justify-content-center align-items-center" style={{ width: "52px", height: "52px", backgroundColor: "rgba(255, 255, 255, 0.15)" }}>
                  <i className="fa-solid fa-users fs-4 text-white"></i>
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Registrasi */}
          <div className="col-12 col-md-6 col-lg-3">
            <div 
              className="card border-0 shadow-sm text-white h-100" 
              style={{ 
                background: "linear-gradient(135deg, #11998e 0%, #38ef7d 100%)",
                transition: "transform 0.2s, box-shadow 0.2s",
                borderRadius: "12px",
                cursor: "default"
              }}
              onMouseOver={(e) => {
                e.currentTarget.style.transform = "translateY(-4px)";
                e.currentTarget.style.boxShadow = "0 8px 20px rgba(17, 153, 142, 0.3)";
              }}
              onMouseOut={(e) => {
                e.currentTarget.style.transform = "translateY(0)";
                e.currentTarget.style.boxShadow = "none";
              }}
            >
              <div className="card-body d-flex align-items-center justify-content-between p-4">
                <div>
                  <h6 className="card-subtitle mb-1 text-white-50 text-uppercase fw-semibold" style={{ fontSize: '11px', letterSpacing: '0.5px' }}>
                    Mahasiswa Registrasi (FIX)
                  </h6>
                  <h2 className="card-title mb-0 fw-bold">{JTotalReg}</h2>
                  <small className="text-white-50 fw-semibold">
                    {Persen}% dari Pendaftar
                  </small>
                </div>
                <div className="rounded-circle d-flex justify-content-center align-items-center" style={{ width: "52px", height: "52px", backgroundColor: "rgba(255, 255, 255, 0.15)" }}>
                  <i className="fa-solid fa-user-check fs-4 text-white"></i>
                </div>
              </div>
            </div>
          </div>

          {/* Card 3: Belum Registrasi */}
          <div className="col-12 col-md-6 col-lg-3">
            <div 
              className="card border-0 shadow-sm text-white h-100" 
              style={{ 
                background: "linear-gradient(135deg, #ff416c 0%, #ff4b2b 100%)",
                transition: "transform 0.2s, box-shadow 0.2s",
                borderRadius: "12px",
                cursor: "default"
              }}
              onMouseOver={(e) => {
                e.currentTarget.style.transform = "translateY(-4px)";
                e.currentTarget.style.boxShadow = "0 8px 20px rgba(255, 65, 108, 0.3)";
              }}
              onMouseOut={(e) => {
                e.currentTarget.style.transform = "translateY(0)";
                e.currentTarget.style.boxShadow = "none";
              }}
            >
              <div className="card-body d-flex align-items-center justify-content-between p-4">
                <div>
                  <h6 className="card-subtitle mb-1 text-white-50 text-uppercase fw-semibold" style={{ fontSize: '11px', letterSpacing: '0.5px' }}>
                    Belum Registrasi
                  </h6>
                  <h2 className="card-title mb-0 fw-bold">{BelumHer}</h2>
                  <small className="text-white-50">
                    {JTotalMhs > 0 ? Math.round((BelumHer / JTotalMhs) * 100) : 0}% belum her
                  </small>
                </div>
                <div className="rounded-circle d-flex justify-content-center align-items-center" style={{ width: "52px", height: "52px", backgroundColor: "rgba(255, 255, 255, 0.15)" }}>
                  <i className="fa-solid fa-user-clock fs-4 text-white"></i>
                </div>
              </div>
            </div>
          </div>

          {/* Card 4: Total Pendapatan (Finance Only) */}
          {isAllowedFinance && (
            <div className="col-12 col-md-6 col-lg-3">
              <div 
                className="card border-0 shadow-sm text-white h-100" 
                style={{ 
                  background: "linear-gradient(135deg, #f39c12 0%, #d35400 100%)",
                  transition: "transform 0.2s, box-shadow 0.2s",
                  borderRadius: "12px",
                  cursor: "default"
                }}
                onMouseOver={(e) => {
                  e.currentTarget.style.transform = "translateY(-4px)";
                  e.currentTarget.style.boxShadow = "0 8px 20px rgba(243, 156, 18, 0.3)";
                }}
                onMouseOut={(e) => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow = "none";
                }}
              >
                <div className="card-body d-flex align-items-center justify-content-between p-4">
                  <div>
                    <h6 className="card-subtitle mb-1 text-white-50 text-uppercase fw-semibold" style={{ fontSize: '11px', letterSpacing: '0.5px' }}>
                      Total Pendapatan Her
                    </h6>
                    <h4 className="card-title mb-0 fw-bold" style={{ fontSize: '1.4rem' }}>{formatRupiah(JTotalBayar)}</h4>
                    <small className="text-white-50">Rupiah terbayarkan</small>
                  </div>
                  <div className="rounded-circle d-flex justify-content-center align-items-center" style={{ width: "52px", height: "52px", backgroundColor: "rgba(255, 255, 255, 0.15)" }}>
                    <i className="fa-solid fa-wallet fs-4 text-white"></i>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Main Rangkuman Table Card */}
        <div className="card shadow-sm border-0">
          <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center border-0">
            <h4 className="card-title mb-0 fw-bold text-dark d-flex align-items-center fs-5">
              <i className="fa-solid fa-file-invoice text-danger me-2"></i>
              Laporan Pendaftaran Mahasiswa (Dikelompokkan per Fakultas)
            </h4>
            <button 
              className="btn btn-sm btn-outline-success fw-bold d-flex align-items-center px-3"
              onClick={handleExportSummaryExcel}
            >
              <i className="fa-solid fa-file-excel me-2"></i> Ekspor Rangkuman
            </button>
          </div>
          <div className="card-body p-0">
            <div className="table-responsive">
              <table className="table table-hover mb-0 align-middle">
                <thead>
                  <tr className="table-dark text-nowrap">
                    <th className="py-3 px-4 border-0" style={{ backgroundColor: "#A01E32" }}>Prodi / Nama</th>
                    {periods.map((prd) => (
                      <th key={prd.id} className="text-center py-3 border-0" style={{ backgroundColor: "#A01E32" }}>
                        {prd.pmbperiodid}
                      </th>
                    ))}
                    <th className="text-center py-3 border-0" style={{ backgroundColor: "#A01E32" }}>Total</th>
                    <th className="text-center py-3 border-0" style={{ backgroundColor: "#A01E32" }}>Reg (FIX)</th>
                    <th className="text-center py-3 border-0" style={{ backgroundColor: "#A01E32" }}>Belum</th>
                    {isAllowedFinance && (
                      <th className="text-end py-3 px-4 border-0" style={{ backgroundColor: "#A01E32" }}>Total Heregistrasi</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {/* Render grouped faculties */}
                  {fakultas.map((fak) => {
                    const prodisInFak = getProdisInFakultas(fak.fakultasid || fak.id);
                    if (prodisInFak.length === 0) return null;

                    // Subtotal calculation helpers
                    const subPeriods = periods.map(() => 0);
                    let subTotal = 0;
                    let subReg = 0;
                    let subBayar = 0;

                    prodisInFak.forEach((p) => {
                      const prodiId = String(p.prodiid || p.id);
                      const prodiStudents = students.filter((s) => String(s.pilihan1) === prodiId);
                      
                      periods.forEach((prd, idx) => {
                        const pStudents = prodiStudents.filter((s) => String(s.pmbperiodid) === String(prd.pmbperiodid));
                        subPeriods[idx] += pStudents.length;
                      });

                      const totalDaftar = prodiStudents.length;
                      const totalReg = prodiStudents.filter((s) => Number(s.totalbayar || 0) > 0).length;
                      const totalBayar = prodiStudents.filter((s) => Number(s.totalbayar || 0) > 0).reduce((sum, s) => sum + Number(s.totalbayar || 0), 0);

                      subTotal += totalDaftar;
                      subReg += totalReg;
                      subBayar += totalBayar;
                    });

                    return (
                      <tr key={fak.id} style={{ display: "contents" }}>
                        {/* Faculty Header Row */}
                        <tr className="table-secondary fw-bold" style={{ backgroundColor: "#eaeaea" }}>
                          <td colSpan={1 + periods.length + 3 + (isAllowedFinance ? 1 : 0)} className="py-2.5 px-4 text-dark text-uppercase">
                            <i className="fa-solid fa-graduation-cap me-2 text-danger"></i>
                            {fak.nama}
                          </td>
                        </tr>

                        {/* Prodi rows */}
                        {prodisInFak.map((p) => {
                          const prodiId = String(p.prodiid || p.id);
                          const prodiStudents = students.filter((s) => String(s.pilihan1) === prodiId);
                          
                          let rowTotal = 0;
                          let rowReg = 0;
                          let rowBayar = 0;

                          return (
                            <tr key={p.id}>
                              <td className="py-2.5 px-5">
                                <span className="fw-bold d-block text-dark" style={{ fontSize: "13px" }}>
                                  <i className="fa-solid fa-circle-notch text-danger me-2" style={{ fontSize: "9px" }}></i>
                                  {prodiId}
                                </span>
                                <small className="text-muted text-uppercase" style={{ fontSize: "11px", fontWeight: "600" }}>{p.nama}</small>
                              </td>
                              {periods.map((prd) => {
                                const pStudents = prodiStudents.filter((s) => String(s.pmbperiodid) === String(prd.pmbperiodid));
                                const pDaftar = pStudents.length;
                                const pReg = pStudents.filter((s) => Number(s.totalbayar || 0) > 0).length;
                                const pBayar = pStudents.filter((s) => Number(s.totalbayar || 0) > 0).reduce((sum, s) => sum + Number(s.totalbayar || 0), 0);

                                rowTotal += pDaftar;
                                rowReg += pReg;
                                rowBayar += pBayar;

                                return (
                                  <td key={prd.id} className="text-center">
                                    <span className="badge bg-secondary text-dark px-2 py-1 fw-medium" style={{ fontSize: "12px" }}>
                                      {pDaftar}
                                    </span>
                                  </td>
                                );
                              })}
                              <td className="text-center fw-bold text-dark" style={{ fontSize: "13px" }}>{rowTotal}</td>
                              <td className="text-center table-success" style={{ backgroundColor: "rgba(25, 135, 84, 0.05)" }}>
                                <button
                                  onClick={() => {
                                    setSelectedProdiId(prodiId);
                                    setSelectedProdiName(p.nama);
                                    setView("detailreg");
                                    setSearchQuery("");
                                  }}
                                  className="btn btn-link fw-bold text-success text-decoration-none fs-6 p-0 border-0"
                                >
                                  {rowReg}
                                </button>
                              </td>
                              <td className="text-center table-danger" style={{ backgroundColor: "rgba(220, 53, 69, 0.05)" }}>
                                <button
                                  onClick={() => {
                                    setSelectedProdiId(prodiId);
                                    setSelectedProdiName(p.nama);
                                    setView("detaildaftar");
                                    setSearchQuery("");
                                  }}
                                  className="btn btn-link fw-bold text-danger text-decoration-none fs-6 p-0 border-0"
                                >
                                  {rowTotal - rowReg}
                                </button>
                              </td>
                              {isAllowedFinance && (
                                <td className="text-end py-2.5 px-4 fw-semibold text-success-emphasis" style={{ fontSize: "13px" }}>
                                  {formatRupiah(rowBayar)}
                                </td>
                              )}
                            </tr>
                          );
                        })}

                        {/* Faculty Subtotal Row */}
                        <tr className="fw-bold align-middle" style={{ backgroundColor: "#f8f9fa", borderBottom: "2px solid #dee2e6" }}>
                          <td className="py-2.5 px-4 text-muted text-uppercase" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                            Subtotal {fak.nama}
                          </td>
                          {subPeriods.map((val, idx) => (
                            <td key={idx} className="text-center fs-6">{val}</td>
                          ))}
                          <td className="text-center fs-6">{subTotal}</td>
                          <td className="text-center text-success fs-6">{subReg}</td>
                          <td className="text-center text-danger fs-6">{subTotal - subReg}</td>
                          {isAllowedFinance && (
                            <td className="text-end py-2.5 px-4 text-success fs-6">{formatRupiah(subBayar)}</td>
                          )}
                        </tr>
                      </tr>
                    );
                  })}

                  {/* Render unclassified prodis */}
                  {unclassifiedProdis.length > 0 && (() => {
                    const subPeriods = periods.map(() => 0);
                    let subTotal = 0;
                    let subReg = 0;
                    let subBayar = 0;

                    unclassifiedProdis.forEach((p) => {
                      const prodiId = String(p.prodiid || p.id);
                      const prodiStudents = students.filter((s) => String(s.pilihan1) === prodiId);
                      
                      periods.forEach((prd, idx) => {
                        const pStudents = prodiStudents.filter((s) => String(s.pmbperiodid) === String(prd.pmbperiodid));
                        subPeriods[idx] += pStudents.length;
                      });

                      const totalDaftar = prodiStudents.length;
                      const totalReg = prodiStudents.filter((s) => Number(s.totalbayar || 0) > 0).length;
                      const totalBayar = prodiStudents.filter((s) => Number(s.totalbayar || 0) > 0).reduce((sum, s) => sum + Number(s.totalbayar || 0), 0);

                      subTotal += totalDaftar;
                      subReg += totalReg;
                      subBayar += totalBayar;
                    });

                    return (
                      <tr style={{ display: "contents" }}>
                        {/* Unclassified Header Row */}
                        <tr className="table-secondary fw-bold" style={{ backgroundColor: "#eaeaea" }}>
                          <td colSpan={1 + periods.length + 3 + (isAllowedFinance ? 1 : 0)} className="py-2.5 px-4 text-dark text-uppercase">
                            <i className="fa-solid fa-graduation-cap me-2 text-danger"></i>
                            Lainnya / Tanpa Fakultas
                          </td>
                        </tr>

                        {/* Unclassified prodis */}
                        {unclassifiedProdis.map((p) => {
                          const prodiId = String(p.prodiid || p.id);
                          const prodiStudents = students.filter((s) => String(s.pilihan1) === prodiId);
                          
                          let rowTotal = 0;
                          let rowReg = 0;
                          let rowBayar = 0;

                          return (
                            <tr key={p.id}>
                              <td className="py-2.5 px-5">
                                <span className="fw-bold d-block text-dark" style={{ fontSize: "13px" }}>
                                  <i className="fa-solid fa-circle-notch text-danger me-2" style={{ fontSize: "9px" }}></i>
                                  {prodiId}
                                </span>
                                <small className="text-muted text-uppercase" style={{ fontSize: "11px", fontWeight: "600" }}>{p.nama}</small>
                              </td>
                              {periods.map((prd) => {
                                const pStudents = prodiStudents.filter((s) => String(s.pmbperiodid) === String(prd.pmbperiodid));
                                const pDaftar = pStudents.length;
                                const pReg = pStudents.filter((s) => Number(s.totalbayar || 0) > 0).length;
                                const pBayar = pStudents.filter((s) => Number(s.totalbayar || 0) > 0).reduce((sum, s) => sum + Number(s.totalbayar || 0), 0);

                                rowTotal += pDaftar;
                                rowReg += pReg;
                                rowBayar += pBayar;

                                return (
                                  <td key={prd.id} className="text-center">
                                    <span className="badge bg-secondary text-dark px-2 py-1 fw-medium" style={{ fontSize: "12px" }}>
                                      {pDaftar}
                                    </span>
                                  </td>
                                );
                              })}
                              <td className="text-center fw-bold text-dark" style={{ fontSize: "13px" }}>{rowTotal}</td>
                              <td className="text-center table-success" style={{ backgroundColor: "rgba(25, 135, 84, 0.05)" }}>
                                <button
                                  onClick={() => {
                                    setSelectedProdiId(prodiId);
                                    setSelectedProdiName(p.nama);
                                    setView("detailreg");
                                    setSearchQuery("");
                                  }}
                                  className="btn btn-link fw-bold text-success text-decoration-none fs-6 p-0 border-0"
                                >
                                  {rowReg}
                                </button>
                              </td>
                              <td className="text-center table-danger" style={{ backgroundColor: "rgba(220, 53, 69, 0.05)" }}>
                                <button
                                  onClick={() => {
                                    setSelectedProdiId(prodiId);
                                    setSelectedProdiName(p.nama);
                                    setView("detaildaftar");
                                    setSearchQuery("");
                                  }}
                                  className="btn btn-link fw-bold text-danger text-decoration-none fs-6 p-0 border-0"
                                >
                                  {rowTotal - rowReg}
                                </button>
                              </td>
                              {isAllowedFinance && (
                                <td className="text-end py-2.5 px-4 fw-semibold text-success-emphasis" style={{ fontSize: "13px" }}>
                                  {formatRupiah(rowBayar)}
                                </td>
                              )}
                            </tr>
                          );
                        })}

                        {/* Unclassified Subtotal Row */}
                        <tr className="fw-bold align-middle" style={{ backgroundColor: "#f8f9fa", borderBottom: "2px solid #dee2e6" }}>
                          <td className="py-2.5 px-4 text-muted text-uppercase" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                            Subtotal Lainnya
                          </td>
                          {subPeriods.map((val, idx) => (
                            <td key={idx} className="text-center fs-6">{val}</td>
                          ))}
                          <td className="text-center fs-6">{subTotal}</td>
                          <td className="text-center text-success fs-6">{subReg}</td>
                          <td className="text-center text-danger fs-6">{subTotal - subReg}</td>
                          {isAllowedFinance && (
                            <td className="text-end py-2.5 px-4 text-success fs-6">{formatRupiah(subBayar)}</td>
                          )}
                        </tr>
                      </tr>
                    );
                  })()}

                  {/* Table Footer - Grand Total */}
                  <tr className="table-secondary align-middle fw-bold">
                    <td className="py-3 px-4 text-uppercase border-0">TOTAL KESELURUHAN</td>
                    {periods.map((prd) => {
                      const periodTotal = students.filter((s) => String(s.pmbperiodid) === String(prd.pmbperiodid)).length;
                      return (
                        <td key={prd.id} className="text-center border-0 fs-6">
                          {periodTotal}
                        </td>
                      );
                    })}
                    <td className="text-center border-0 fs-6">{JTotalMhs}</td>
                    <td className="text-center border-0 text-success fs-5">{JTotalReg}</td>
                    <td className="text-center border-0 text-danger fs-5">{BelumHer}</td>
                    {isAllowedFinance && (
                      <td className="text-end py-3 px-4 border-0 text-success fs-6">{formatRupiah(JTotalBayar)}</td>
                    )}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Drill-down Detail View: 'detailreg' or 'detaildaftar'
  const isReg = view === "detailreg";
  const rawDetailStudents = students.filter(
    (s) => String(s.pilihan1) === String(selectedProdiId) && activePeriodIds.includes(String(s.pmbperiodid))
  );

  const detailStudents = isReg
    ? rawDetailStudents.filter((s) => Number(s.totalbayar || 0) > 0)
    : rawDetailStudents.filter((s) => Number(s.totalbayar || 0) <= 0);

  // Search filtering in detail
  const filteredDetail = detailStudents.filter((s) => {
    const q = searchQuery.toLowerCase();
    return (
      String(s.nama || "").toLowerCase().includes(q) ||
      String(s.pmbid || s.id || "").toLowerCase().includes(q) ||
      String(s.mhswid || "").toLowerCase().includes(q) ||
      String(s.asalsekolah || "").toLowerCase().includes(q) ||
      String(s.telepon || "").toLowerCase().includes(q) ||
      String(s.email || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="container-fluid py-2">
      {/* Header and Actions */}
      <div className="card shadow-sm border-0 mb-4">
        <div className="card-header bg-white py-3 border-0 d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3">
          <div className="d-flex align-items-center">
            <button
              type="button"
              onClick={() => setView("summary")}
              className="btn btn-outline-danger btn-sm me-3 d-flex align-items-center px-3"
            >
              <i className="fa-solid fa-arrow-left me-2"></i> Kembali
            </button>
            <div>
              <h4 className="card-title mb-0 fw-bold text-dark fs-5">
                {isReg ? "Detail Mahasiswa Registrasi (FIX)" : "Detail Mahasiswa Belum Registrasi"}
              </h4>
              <small className="text-muted fw-semibold">Prodi: {selectedProdiId} - {selectedProdiName}</small>
            </div>
          </div>

          <div>
            <button
              onClick={() => handleExportDetailExcel(filteredDetail, isReg ? `Detail_Registrasi_${selectedProdiId}` : `Detail_Belum_Registrasi_${selectedProdiId}`)}
              className="btn btn-sm btn-success fw-bold d-flex align-items-center px-3"
            >
              <i className="fa-solid fa-file-excel me-2"></i> Ekspor Excel
            </button>
          </div>
        </div>

        <div className="card-body">
          {/* Filters Area */}
          <div className="row mb-3 align-items-center">
            <div className="col-12 col-md-5 col-lg-4">
              <div className="input-group input-group-sm">
                <span className="input-group-text bg-light border-end-0">
                  <i className="fa-solid fa-magnifying-glass text-muted"></i>
                </span>
                <input
                  type="text"
                  className="form-control border-start-0 ps-0 text-sm"
                  placeholder="Cari PMBID, NIM, Nama, Sekolah..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>
            <div className="col-12 col-md-7 col-lg-8 d-flex justify-content-md-end align-items-center mt-2 mt-md-0">
              <span className="badge bg-secondary text-dark fs-6 px-3 py-1.5 fw-semibold">
                Jumlah Data: {filteredDetail.length} Mahasiswa
              </span>
            </div>
          </div>

          {/* Detail List Table */}
          <div className="table-responsive">
            <table className="table table-hover table-striped mb-0 align-middle">
              <thead>
                <tr className="table-dark text-nowrap">
                  <th className="py-3 text-center border-0" style={{ width: "60px", backgroundColor: "#A01E32" }}>No</th>
                  <th className="py-3 border-0" style={{ width: "160px", backgroundColor: "#A01E32" }}>PMBID / NIM</th>
                  <th className="py-3 border-0" style={{ backgroundColor: "#A01E32" }}>Data Mahasiswa</th>
                  {isAllowedFinance && (
                    <th className="py-3 text-end border-0" style={{ width: "160px", backgroundColor: "#A01E32" }}>Total Bayar</th>
                  )}
                  <th className="py-3 border-0" style={{ width: "240px", backgroundColor: "#A01E32" }}>Prodi / Periode</th>
                </tr>
              </thead>
              <tbody>
                {filteredDetail.length === 0 ? (
                  <tr>
                    <td colSpan={isAllowedFinance ? 5 : 4} className="text-center py-5 text-muted">
                      <i className="fa-solid fa-circle-exclamation fs-3 mb-2 d-block text-warning"></i>
                      Tidak ditemukan data mahasiswa yang cocok dengan kriteria.
                    </td>
                  </tr>
                ) : (
                  filteredDetail.map((student, index) => {
                    const pPeriod = periods.find((p) => String(p.pmbperiodid) === String(student.pmbperiodid));
                    const pProdi = prodi.find((p) => String(p.prodiid || p.id) === String(student.pilihan1));
                    return (
                      <tr key={student.id}>
                        <td className="text-center fw-semibold text-muted">{index + 1}</td>
                        <td>
                          <span className="fw-bold text-dark d-block" style={{ fontSize: "14px" }}>
                            {student.pmbid || student.id}
                          </span>
                          <small className="badge bg-light text-dark border fw-medium mt-1">
                            NIM: {student.mhswid || "-"}
                          </small>
                        </td>
                        <td className="py-2.5">
                          <span className="fw-bold d-block text-dark mb-1" style={{ fontSize: "14px" }}>
                            {student.nama}
                          </span>
                          <div className="d-flex flex-wrap gap-3" style={{ fontSize: "12px" }}>
                            <span className="text-muted">
                              <i className="fa-solid fa-phone me-1 text-success"></i>
                              <a 
                                href={`https://wa.me/${String(student.telepon || "").replace(/[^0-9]/g, "")}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-decoration-none text-muted fw-semibold hover-primary"
                              >
                                {student.telepon || "-"}
                              </a>
                            </span>
                            <span className="text-muted">
                              <i className="fa-solid fa-envelope me-1 text-danger"></i>
                              {student.email || "-"}
                            </span>
                            <span className="text-muted">
                              <i className="fa-solid fa-school me-1 text-primary"></i>
                              {student.asalsekolah || "-"}
                            </span>
                            <span className="text-muted">
                              <i className="fa-solid fa-location-dot me-1 text-warning"></i>
                              {student.alamat || "-"}
                            </span>
                          </div>
                        </td>
                        {isAllowedFinance && (
                          <td className="text-end fw-semibold text-success-emphasis" style={{ fontSize: "13px" }}>
                            {formatRupiah(student.totalbayar)}
                          </td>
                        )}
                        <td>
                          <span className="d-block fw-semibold text-dark mb-0.5" style={{ fontSize: "13px" }}>
                            {pProdi ? pProdi.nama : student.pilihan1}
                          </span>
                          <small className="text-muted" style={{ fontSize: "11px", fontWeight: "600" }}>
                            Periode: {pPeriod ? pPeriod.nama : student.pmbperiodid}
                          </small>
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
