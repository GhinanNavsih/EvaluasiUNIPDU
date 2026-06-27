import { useEffect, useState } from "react";
import { collection, getDocs, updateDoc, doc } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";

export default function BannerAfiliasi() {
  const [loading, setLoading] = useState(false);
  const [docId, setDocId] = useState(null);

  // Form state using lowercase keys to match database schema
  const [form, setForm] = useState({
    bannerid: 1,
    gambar: "",
    namafile: "",
    deskripsi: "",
  });

  const [previewSrc, setPreviewSrc] = useState("");

  // Helper to convert legacy binary strings from DB to base64 for display
  const binaryToBase64 = (str) => {
    if (!str) return "";
    if (str.startsWith("data:image")) return str; // Already base64
    try {
      let binary = "";
      const len = str.length;
      for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(str.charCodeAt(i) & 0xff);
      }
      return "data:image/jpeg;base64," + btoa(binary);
    } catch (e) {
      console.error("Gagal men-convert gambar binary ke base64:", e);
      return "";
    }
  };

  const loadData = async () => {
    try {
      setLoading(true);
      const bannerSnap = await getDocs(collection(db, "banner"));
      if (!bannerSnap.empty) {
        const docRef = bannerSnap.docs[0];
        const data = docRef.data();
        setDocId(docRef.id);
        
        const initialForm = {
          bannerid: data.bannerid || 1,
          gambar: data.gambar || "",
          namafile: data.namafile || "",
          deskripsi: data.deskripsi || "",
        };
        setForm(initialForm);

        // Set initial preview converting legacy binary format if necessary
        if (data.gambar) {
          setPreviewSrc(binaryToBase64(data.gambar));
        }
      }
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal memuat data banner: " + error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      const allowed = ["jpg", "jpeg", "png", "webp"];
      const ext = file.name.split(".").pop().toLowerCase();
      if (!allowed.includes(ext)) {
        Swal.fire("Peringatan", "Format gambar tidak didukung (gunakan JPG, JPEG, PNG, atau WEBP)", "warning");
        e.target.value = ""; // Reset input
        return;
      }

      const maxSize = 3 * 1024 * 1024; // 3MB matching PHP upload limit
      if (file.size > maxSize) {
        Swal.fire("Peringatan", "Ukuran gambar maksimal 3MB", "warning");
        e.target.value = ""; // Reset input
        return;
      }

      const reader = new FileReader();
      reader.onload = (event) => {
        setForm((prev) => ({
          ...prev,
          gambar: event.target.result, // base64 data URL
          namafile: "banner_pmb." + ext,
        }));
        setPreviewSrc(event.target.result);
      };
      reader.readAsDataURL(file);
    }
  };

  // WYSIWYG selection helper
  const insertHTML = (startTag, endTag) => {
    const textarea = document.getElementById("deskripsi");
    if (!textarea) return;

    const startPos = textarea.selectionStart;
    const endPos = textarea.selectionEnd;
    const text = textarea.value;
    const selectedText = text.substring(startPos, endPos);
    
    const replacement = startTag + selectedText + endTag;
    const newValue = text.substring(0, startPos) + replacement + text.substring(endPos);
    
    setForm((prev) => ({
      ...prev,
      deskripsi: newValue
    }));

    setTimeout(() => {
      textarea.focus();
      const newCursorPos = startPos + startTag.length + selectedText.length + endTag.length;
      textarea.setSelectionRange(newCursorPos, newCursorPos);
    }, 50);
  };

  const clearTags = () => {
    const textarea = document.getElementById("deskripsi");
    if (!textarea) return;

    const startPos = textarea.selectionStart;
    const endPos = textarea.selectionEnd;
    const text = textarea.value;
    const selectedText = text.substring(startPos, endPos);

    const cleanedText = selectedText.replace(/<\/?[^>]+(>|$)/g, "");
    const newValue = text.substring(0, startPos) + cleanedText + text.substring(endPos);

    setForm((prev) => ({
      ...prev,
      deskripsi: newValue
    }));

    setTimeout(() => {
      textarea.focus();
      const newCursorPos = startPos + cleanedText.length;
      textarea.setSelectionRange(newCursorPos, newCursorPos);
    }, 50);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!docId) {
      Swal.fire("Error", "Dokumen tidak ditemukan di database", "error");
      return;
    }

    try {
      const docRef = doc(db, "banner", docId);
      await updateDoc(docRef, {
        gambar: form.gambar,
        namafile: form.namafile,
        deskripsi: form.deskripsi.trim(),
      });

      Swal.fire("Berhasil", "Banner afiliator berhasil diperbarui", "success");
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal menyimpan banner: " + error.message, "error");
    }
  };

  return (
    <div className="container-fluid">
      <h1 className="mb-4 fs-3">Banner Afiliator PMB</h1>

      <div className="card shadow-sm border-0">
        <div className="card-header bg-white py-3">
          <h5 className="mb-0">Ubah Banner Afiliasi</h5>
        </div>

        <form onSubmit={handleSave}>
          <div className="card-body">
            {loading ? (
              <div className="text-center py-4">Memuat data banner...</div>
            ) : (
              <div className="row">
                {/* Gambar Input & Preview */}
                <div className="col-12 mb-4">
                  <label className="form-label fw-semibold">Gambar Banner</label>
                  <div className="mb-3">
                    {previewSrc ? (
                      <img
                        src={previewSrc}
                        alt="Preview Banner"
                        className="img-fluid img-thumbnail"
                        style={{ maxHeight: "250px", display: "block" }}
                      />
                    ) : (
                      <div className="p-4 border border-dashed rounded text-center text-muted bg-light" style={{ maxWidth: "350px" }}>
                        Belum ada gambar banner.
                      </div>
                    )}
                  </div>
                  <input
                    type="file"
                    className="form-control"
                    accept="image/*"
                    onChange={handleFileChange}
                    style={{ maxWidth: "500px" }}
                  />
                  <div className="form-text mt-1 text-muted">
                    Format yang didukung: JPG, JPEG, PNG, WEBP. Maksimal ukuran file 3MB.
                  </div>
                </div>

                {/* Deskripsi (WYSIWYG) */}
                <div className="col-12 mb-3">
                  <label className="form-label fw-semibold">Deskripsi</label>
                  <div className="d-flex gap-1 mb-1 bg-light p-1 border rounded-top" style={{ borderBottom: "none", maxWidth: "800px" }}>
                    <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTML("<b>", "</b>")} title="Teks Tebal"><strong>B</strong></button>
                    <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTML("<i>", "</i>")} title="Teks Miring"><em>I</em></button>
                    <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTML("<u>", "</u>")} title="Teks Garis Bawah"><u>U</u></button>
                    <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTML("<br>", "")} title="Ganti Baris (Line Break)">↵ Break</button>
                    <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTML("<p>", "</p>")} title="Paragraf">&para; Paragraph</button>
                    <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={clearTags} title="Bersihkan Format">🧹 Clear</button>
                  </div>
                  <textarea
                    id="deskripsi"
                    className="form-control"
                    rows="6"
                    style={{ borderTopLeftRadius: 0, borderTopRightRadius: 0, maxWidth: "800px" }}
                    placeholder="Tulis deskripsi banner di sini..."
                    value={form.deskripsi}
                    onChange={(e) => setForm({ ...form, deskripsi: e.target.value })}
                  ></textarea>
                </div>
              </div>
            )}
          </div>

          <div className="card-footer bg-white py-3">
            <button type="submit" className="btn btn-primary me-2">
              <i className="fa fa-save me-1"></i> Simpan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
