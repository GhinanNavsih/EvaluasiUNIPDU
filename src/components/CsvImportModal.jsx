import { useState } from "react";
import * as XLSX from "xlsx";

export default function CsvImportModal({
  isOpen,
  onClose,
  onImport,
  title = "Import Data dari CSV",
  expectedHeaders = [],
}) {
  const [file, setFile] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);

  if (!isOpen) return null;

  const handleImport = async () => {
    if (!file) {
      alert("Pilih file terlebih dahulu");
      return;
    }

    setIsProcessing(true);

    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        // xlsx automatically handles CSV structures perfectly
        const workbook = XLSX.read(data, { type: "array" });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        
        // Convert to array of objects, using empty strings for missing cells
        const parsedData = XLSX.utils.sheet_to_json(worksheet, { defval: "" });
        
        if (parsedData.length === 0) {
          alert("File kosong atau format tidak valid.");
          setIsProcessing(false);
          return;
        }

        // Optional: Warn if expected headers are missing
        if (expectedHeaders.length > 0) {
          const fileHeaders = Object.keys(parsedData[0]).map((h) => h.toLowerCase());
          const missingHeaders = expectedHeaders.filter(
            (h) => !fileHeaders.includes(h.toLowerCase())
          );
          if (missingHeaders.length > 0) {
            alert(`Peringatan: Header berikut mungkin hilang dari CSV: ${missingHeaders.join(", ")}`);
          }
        }

        // Hand parsed data back to the parent page to save to the database
        await onImport(parsedData);
        
        setFile(null);
      } catch (error) {
        console.error(error);
        alert("Terjadi kesalahan saat membaca file: " + error.message);
      } finally {
        setIsProcessing(false);
      }
    };

    reader.onerror = () => {
      alert("Gagal membaca file.");
      setIsProcessing(false);
    };

    reader.readAsArrayBuffer(file);
  };

  return (
    <div className="card shadow-sm border-0 mb-4">
      <div className="card-header bg-white">
        <h5 className="mb-0">{title}</h5>
      </div>
      <div className="card-body">
        <div className="mb-3">
          <label className="form-label">Pilih File (CSV)</label>
          <input
            type="file"
            accept=".csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel"
            className="form-control"
            onChange={(e) => setFile(e.target.files[0])}
            disabled={isProcessing}
          />
          {expectedHeaders.length > 0 && (
            <div className="form-text">
              Pastikan baris pertama memiliki kolom: <strong>{expectedHeaders.join(", ")}</strong>.
            </div>
          )}
        </div>
        <button
          className="btn btn-success me-2"
          onClick={handleImport}
          disabled={isProcessing}
        >
          {isProcessing ? "Memproses..." : "Import Data"}
        </button>
        <button
          className="btn btn-secondary"
          onClick={() => {
            setFile(null);
            onClose();
          }}
          disabled={isProcessing}
        >
          Batal
        </button>
      </div>
    </div>
  );
}