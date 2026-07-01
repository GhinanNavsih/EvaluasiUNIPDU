import { useState } from "react";
import { collection, addDoc, doc, setDoc, Timestamp } from "firebase/firestore";
import * as XLSX from "xlsx";

import { db } from "../../firebase/config";

export default function ImportCSV() {
  const [file, setFile] = useState(null);
  const [collectionName, setCollectionName] = useState("");
  const [dataPreview, setDataPreview] = useState([]);
  const [headers, setHeaders] = useState([]);
  const [docIdField, setDocIdField] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [importStatus, setImportStatus] = useState("");

  const handleFileUpload = (e) => {
    const selectedFile = e.target.files[0];
    if (!selectedFile) return;
    setFile(selectedFile);

    const reader = new FileReader();
    reader.onload = (event) => {
      const data = new Uint8Array(event.target.result);
      // cellDates: true memaksa library membaca format tanggal Excel sebagai objek Date JavaScript
      const workbook = XLSX.read(data, { type: "array", cellDates: true });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const rawData = XLSX.utils.sheet_to_json(worksheet, { defval: "" });

      if (rawData.length > 0) {
        const formattedData = rawData.map((row) => {
          const newRow = {};
          for (let key in row) {
            const cleanKey = key.trim().toLowerCase();
            newRow[cleanKey] = row[key];
          }
          return newRow;
        });

        setHeaders(Object.keys(formattedData[0]));
        setDataPreview(formattedData);
      } else {
        setHeaders([]);
        setDataPreview([]);
        setDocIdField("");
      }
    };
    reader.readAsArrayBuffer(selectedFile);
  };

  const handleImport = async () => {
    if (!collectionName.trim()) {
      alert("Harap isi Nama Koleksi (tabel) Firebase tujuan!");
      return;
    }
    if (dataPreview.length === 0) {
      alert("Tidak ada data untuk diimport!");
      return;
    }

    setIsProcessing(true);
    setImportStatus("Memulai import...");
    let successCount = 0;
    let errorCount = 0;

    try {
      for (let i = 0; i < dataPreview.length; i++) {
        // Buat duplikat baris agar preview data asli tidak termodifikasi
        const row = { ...dataPreview[i] };
        
        try {
          // Evaluasi setiap field untuk mendeteksi tanggal dan merubahnya jadi Timestamp
          for (let key in row) {
            const val = row[key];
            if (val instanceof Date) {
              // Jika nilai sudah berupa Date (berasal dari cell Excel Date)
              row[key] = Timestamp.fromDate(val);
            } else if (typeof val === "string" && val.trim() !== "") {
              const strVal = val.trim();
              
              // 1. Identifikasi dari NAMA KOLOM yang mengandung kata "tanggal", "date", atau "waktu"
              const isDateColumn = /tanggal|date|waktu/i.test(key);
              // 2. Identifikasi dari ISI KOLOM yang formatnya identik dengan tanggal (ISO / YYYY-MM-DD)
              const dateRegex = /^\d{4}-\d{2}-\d{2}(?:[T\s]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?)?$/;
              
              if (isDateColumn || dateRegex.test(strVal)) {
                let parsedDate = new Date(strVal);
                
                // Jika standar JS gagal mem-parsing, coba tangkap format DD/MM/YYYY atau DD-MM-YYYY khas Indonesia
                if (isNaN(parsedDate.getTime())) {
                  const parts = strVal.split(/[-/]/);
                  if (parts.length === 3) {
                    parsedDate = new Date(`${parts[2]}-${parts[1]}-${parts[0]}`); // Ubah menjadi YYYY-MM-DD
                  }
                }

                // Jika sudah menjadi tanggal valid, ganti tipe datanya menjadi Timestamp
                if (!isNaN(parsedDate.getTime())) {
                  row[key] = Timestamp.fromDate(parsedDate);
                }
              }
            }
          }

          // Gunakan field yang dipilih sebagai Document ID jika valid
          if (docIdField === "_AUTO_INCREMENT_") {
            const customDocId = String(i + 1);
            await setDoc(doc(db, collectionName.trim(), customDocId), row);
          } else if (docIdField && row[docIdField] !== undefined && row[docIdField] !== "") {
            const customDocId = String(row[docIdField]).trim();
            await setDoc(doc(db, collectionName.trim(), customDocId), row);
          } else {
            // Jika tidak, biarkan Firestore men-generate ID secara otomatis
            await addDoc(collection(db, collectionName.trim()), row);
          }
          successCount++;
          setImportStatus(`Mengimport... (${successCount}/${dataPreview.length})`);
        } catch (err) {
          console.error("Gagal insert baris:", row, err);
          errorCount++;
        }
      }
      alert(`Import selesai!\nBerhasil: ${successCount}\nGagal: ${errorCount}`);
      setFile(null);
      setDataPreview([]);
      setHeaders([]);
      setDocIdField("");
      document.getElementById("csvFileInput").value = "";
    } catch (error) {
      console.error(error);
      alert("Terjadi kesalahan sistem saat import.");
    } finally {
      setIsProcessing(false);
      setImportStatus("");
    }
  };


  return (
    <div className="container-fluid">
      <h1 className="mb-4 fs-3">Import Data CSV ke Firebase</h1>

      <div className="card shadow-sm border-0 mb-4">
        <div className="card-body">
          <div className="row mb-3">
            <div className="col-md-4">
              <label className="form-label fw-bold">Nama Koleksi (Table) Tujuan</label>
              <input
                type="text"
                className="form-control"
                value={collectionName}
                onChange={(e) => setCollectionName(e.target.value)}
                placeholder="Contoh: users, mahasiswa, pendaftar"
                disabled={isProcessing}
              />
              <div className="form-text">Data akan disimpan ke koleksi Firestore ini.</div>
            </div>
            <div className="col-md-4">
              <label className="form-label fw-bold">Pilih File CSV / Excel</label>
              <input
                id="csvFileInput"
                type="file"
                accept=".csv, .xlsx, .xls"
                className="form-control"
                onChange={handleFileUpload}
                disabled={isProcessing}
              />
            </div>
            <div className="col-md-4">
              <label className="form-label fw-bold">Pilih Document ID (Opsional)</label>
              <select
                className="form-select"
                value={docIdField}
                onChange={(e) => setDocIdField(e.target.value)}
                disabled={isProcessing || headers.length === 0}
              >
                <option value="">-- Auto Generate ID --</option>
              <option value="_AUTO_INCREMENT_">-- Auto Increment (1, 2, 3, ...) --</option>
                {headers.map((h) => (
                  <option key={h} value={h}>{h}</option>
                ))}
              </select>
              <div className="form-text">Biarkan default untuk menggunakan ID otomatis.</div>
            </div>
          </div>

          <div className="mb-3">
            <button
              className="btn btn-primary px-4"
              onClick={handleImport}
              disabled={!file || isProcessing || dataPreview.length === 0}
            >
              {isProcessing ? "Memproses..." : "Mulai Import"}
            </button>
            {importStatus && <span className="ms-3 text-primary fw-medium">{importStatus}</span>}
          </div>
        </div>
      </div>


      {dataPreview.length > 0 && (
        <div className="card shadow-sm border-0">
          <div className="card-header bg-white py-3">
            <h5 className="mb-0">Preview Data ({dataPreview.length} baris)</h5>
          </div>
          <div className="card-body p-0">
            <div className="table-responsive" style={{ maxHeight: "500px", overflowY: "auto" }}>
              <table className="table table-bordered table-striped table-hover align-middle mb-0">
                <thead className="table-dark" style={{ position: "sticky", top: 0, zIndex: 1 }}>
                  <tr>
                    <th className="text-center">#</th>
                    {headers.map((header) => (
                      <th key={header}>{header}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {dataPreview.slice(0, 50).map((row, index) => (
                    <tr key={index}>
                      <td className="text-center">{index + 1}</td>
                      {headers.map((header) => {
                        let cellValue = row[header];
                        // Format objek Date agar bisa dirender sebagai string di tabel preview
                        if (cellValue instanceof Date) {
                          cellValue = cellValue.toLocaleString();
                        }
                        return <td key={header}>{cellValue}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {dataPreview.length > 50 && (
              <div className="p-3 text-muted border-top bg-light">
                * Hanya menampilkan 50 baris pertama sebagai preview. Semua {dataPreview.length} baris akan diimport.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}