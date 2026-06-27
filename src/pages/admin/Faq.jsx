import { useEffect, useState } from "react";
import { collection, getDocs, setDoc, updateDoc, doc, deleteDoc } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";

const generateUUID = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return "faq_" + Date.now() + "_" + Math.random().toString(36).substring(2, 11);
};

export default function Faq() {
  const [faqs, setFaqs] = useState([]);
  const [faqSubs, setFaqSubs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");

  // Modal Visibility States
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditTanyaModal, setShowEditTanyaModal] = useState(false);
  const [showEditJawabModal, setShowEditJawabModal] = useState(false);

  // Active items for editing
  const [activeFaq, setActiveFaq] = useState(null);
  const [activeSub, setActiveSub] = useState(null);

  // Form States
  const [tanyaForm, setTanyaForm] = useState({ Judul: "" });
  const [jawabForm, setJawabForm] = useState({ JudulSub: "" });

  const currentUser = JSON.parse(localStorage.getItem("adminUser")) || {};

  const insertHTMLGeneric = (elementId, startTag, endTag, formState, setFormState, fieldName) => {
    const textarea = document.getElementById(elementId);
    if (!textarea) return;

    const startPos = textarea.selectionStart;
    const endPos = textarea.selectionEnd;
    const text = textarea.value;
    const selectedText = text.substring(startPos, endPos);
    
    const replacement = startTag + selectedText + endTag;
    const newValue = text.substring(0, startPos) + replacement + text.substring(endPos);
    
    setFormState((prev) => ({
      ...prev,
      [fieldName]: newValue
    }));

    setTimeout(() => {
      textarea.focus();
      const newCursorPos = startPos + startTag.length + selectedText.length + endTag.length;
      textarea.setSelectionRange(newCursorPos, newCursorPos);
    }, 50);
  };

  const clearTagsGeneric = (elementId, formState, setFormState, fieldName) => {
    const textarea = document.getElementById(elementId);
    if (!textarea) return;

    const startPos = textarea.selectionStart;
    const endPos = textarea.selectionEnd;
    const text = textarea.value;
    const selectedText = text.substring(startPos, endPos);

    const cleanedText = selectedText.replace(/<\/?[^>]+(>|$)/g, "");
    const newValue = text.substring(0, startPos) + cleanedText + text.substring(endPos);

    setFormState((prev) => ({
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
      // Load FAQ Master
      const faqSnap = await getDocs(collection(db, "faq"));
      const faqData = faqSnap.docs.map((doc) => ({
        ...doc.data(),
        id: doc.id,
      }));
      // Sort by urutan
      faqData.sort((a, b) => Number(a.urutan || 0) - Number(b.urutan || 0));
      setFaqs(faqData);

      // Load FAQ Sub/Jawaban
      const subSnap = await getDocs(collection(db, "faqsub"));
      const subData = subSnap.docs.map((doc) => ({
        ...doc.data(),
        id: doc.id,
      }));
      setFaqSubs(subData);
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal memuat data FAQ: " + error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const getRelatedSub = (faqid) => {
    const parentId = faqid;
    return faqSubs.find((sub) => sub.faqid === parentId);
  };

  const getFormattedDate = () => {
    return new Date().toISOString().split("T")[0]; // YYYY-MM-DD
  };

  // --- ADD FAQ HANDLER ---
  const handleAddFaq = async () => {
    if (!tanyaForm.Judul.trim()) {
      Swal.fire("Peringatan", "Pertanyaan wajib diisi", "warning");
      return;
    }

    try {
      const faqid = generateUUID();
      const faqsubid = generateUUID();
      const nextUrutan = faqs.length > 0 ? Math.max(...faqs.map(f => Number(f.Urutan || f.urutan || 0))) + 1 : 1;
      const today = getFormattedDate();
      const editor = currentUser.username || "admin";

      // 1. Save FAQ Master
      const faqPayload = {
        faqid: faqid,
        judul: tanyaForm.Judul.trim(),
        urutan: nextUrutan,
        na: "N",
        loginbuat: editor,
        loginedit: editor,
        tanggalbuat: new Date(),
        tanggaledit: new Date(),
      };
      await setDoc(doc(db, "faq", faqid), faqPayload);

      // 2. Save FAQ Sub (default "Jawaban")
      const subPayload = {
        faqsubid: faqsubid,
        faqid: faqid,
        judul: "Jawaban", // Default value matching PHP script
        loginbuat: editor,
        loginedit: editor,
        tanggalbuat: new Date(),
        tanggaledit: new Date(),
      };
      await setDoc(doc(db, "faqsub", faqsubid), subPayload);

      Swal.fire("Berhasil", "FAQ baru berhasil ditambahkan", "success");
      setShowAddModal(false);
      setTanyaForm({ Judul: "" });
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal menambahkan FAQ: " + error.message, "error");
    }
  };

  // --- EDIT TANYA HANDLER ---
  const openEditTanya = (faq) => {
    setActiveFaq(faq);
    setTanyaForm({ Judul: faq.judul || "" });
    setShowEditTanyaModal(true);
  };

  const handleUpdateTanya = async () => {
    if (!tanyaForm.Judul.trim()) {
      Swal.fire("Peringatan", "Pertanyaan wajib diisi", "warning");
      return;
    }

    try {
      const today = getFormattedDate();
      const editor = currentUser.username || "admin";
      const faqRef = doc(db, "faq", activeFaq.id);

      await updateDoc(faqRef, {
        judul: tanyaForm.Judul.trim(),
        loginedit: editor,
        tanggaledit: new Date(),
      });

      Swal.fire("Berhasil", "Pertanyaan berhasil diperbarui", "success");
      setShowEditTanyaModal(false);
      setActiveFaq(null);
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal memperbarui pertanyaan: " + error.message, "error");
    }
  };

  // --- EDIT JAWAB HANDLER ---
  const openEditJawab = (faq) => {
    const sub = getRelatedSub(faq.faqid);
    setActiveFaq(faq);
    setActiveSub(sub);
    setJawabForm({ JudulSub: sub ? (sub.judul || "") : "Jawaban" });
    setShowEditJawabModal(true);
  };

  const handleUpdateJawab = async () => {
    if (!jawabForm.JudulSub.trim()) {
      Swal.fire("Peringatan", "Jawaban wajib diisi", "warning");
      return;
    }

    try {
      const today = getFormattedDate();
      const editor = currentUser.username || "admin";

      if (activeSub) {
        // Update existing reply
        const subRef = doc(db, "faqsub", activeSub.id);
        await updateDoc(subRef, {
          judul: jawabForm.JudulSub.trim(),
          loginedit: editor,
          tanggaledit: new Date(),
        });
      } else {
        // Create new reply if none exists defensively
        const faqsubid = generateUUID();
        const subPayload = {
          faqsubid: faqsubid,
          faqid: activeFaq.faqid,
          judul: jawabForm.JudulSub.trim(),
          loginbuat: editor,
          loginedit: editor,
          tanggalbuat: new Date(),
          tanggaledit: new Date(),
        };
        await setDoc(doc(db, "faqsub", faqsubid), subPayload);
      }

      Swal.fire("Berhasil", "Jawaban berhasil diperbarui", "success");
      setShowEditJawabModal(false);
      setActiveFaq(null);
      setActiveSub(null);
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal memperbarui jawaban: " + error.message, "error");
    }
  };

  // --- TOGGLE STATUS HANDLER ---
  const toggleActiveStatus = async (faq) => {
    const currentNa = faq.na || "N";
    const newNa = currentNa === "Y" ? "N" : "Y";

    try {
      const faqRef = doc(db, "faq", faq.id);
      await updateDoc(faqRef, {
        na: newNa,
      });

      Swal.fire({
        title: "Berhasil",
        text: `Status FAQ diubah menjadi ${newNa === "Y" ? "Tidak Aktif" : "Aktif"}`,
        icon: "success",
        timer: 1500,
        showConfirmButton: false,
      });
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal mengubah status FAQ: " + error.message, "error");
    }
  };

  // --- REORDER UP/DOWN HANDLER ---
  const handleUpdateUrutan = async (item, delta) => {
    try {
      const index = faqs.findIndex((f) => f.id === item.id);
      if (index === -1) return;

      const targetIndex = index + delta;
      if (targetIndex < 0 || targetIndex >= faqs.length) return;

      const updatedFaqs = [...faqs];
      // Swap items
      const temp = updatedFaqs[index];
      updatedFaqs[index] = updatedFaqs[targetIndex];
      updatedFaqs[targetIndex] = temp;

      // Update order in Firestore database sequentially
      for (let i = 0; i < updatedFaqs.length; i++) {
        const orderNum = i + 1;
        await updateDoc(doc(db, "faq", updatedFaqs[i].id), {
          urutan: orderNum,
        });
      }

      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal memperbarui urutan FAQ: " + error.message, "error");
    }
  };

  // --- DELETE FAQ HANDLER ---
  const handleDeleteFaq = async (faq) => {
    const result = await Swal.fire({
      title: "Hapus FAQ?",
      text: "Pertanyaan dan jawaban terpilih akan dihapus permanen.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#C82840",
      confirmButtonText: "Ya, Hapus",
      cancelButtonText: "Batal",
    });

    if (!result.isConfirmed) return;

    try {
      // 1. Delete FAQ Master doc
      await deleteDoc(doc(db, "faq", faq.id));

      // 2. Delete related FAQ Sub doc
      const relatedSub = getRelatedSub(faq.faqid);
      if (relatedSub) {
        await deleteDoc(doc(db, "faqsub", relatedSub.id));
      }

      Swal.fire("Berhasil", "FAQ berhasil dihapus", "success");
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal menghapus FAQ: " + error.message, "error");
    }
  };

  // Filter list by search query
  const filteredFaqs = faqs.filter((faq) => {
    const qText = faq.judul || "";
    const relatedSub = getRelatedSub(faq.faqid);
    const aText = relatedSub ? (relatedSub.judul || "") : "";
    return (
      qText.toLowerCase().includes(search.toLowerCase()) ||
      aText.toLowerCase().includes(search.toLowerCase())
    );
  });

  return (
    <div className="container-fluid">
      <h1 className="mb-4 fs-3">FAQ PMB Unipdu</h1>

      {/* MODAL TAMBAH FAQ */}
      {showAddModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header admin-modal-header text-white">
                <h5 className="modal-title">Tambah FAQ Baru</h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => setShowAddModal(false)}
                ></button>
              </div>
              <div className="modal-body">
                <div className="mb-3">
                  <label className="form-label fw-semibold">Pertanyaan</label>
                  <div className="d-flex gap-1 mb-1 bg-light p-1 border rounded-top" style={{ borderBottom: "none" }}>
                    <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTMLGeneric("JudulAdd", "<b>", "</b>", tanyaForm, setTanyaForm, "Judul")} title="Teks Tebal"><strong>B</strong></button>
                    <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTMLGeneric("JudulAdd", "<i>", "</i>", tanyaForm, setTanyaForm, "Judul")} title="Teks Miring"><em>I</em></button>
                    <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTMLGeneric("JudulAdd", "<u>", "</u>", tanyaForm, setTanyaForm, "Judul")} title="Teks Garis Bawah"><u>U</u></button>
                    <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTMLGeneric("JudulAdd", "<br>", "", tanyaForm, setTanyaForm, "Judul")} title="Ganti Baris (Line Break)">↵ Break</button>
                    <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTMLGeneric("JudulAdd", "<p>", "</p>", tanyaForm, setTanyaForm, "Judul")} title="Paragraf">&para; Paragraph</button>
                    <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => clearTagsGeneric("JudulAdd", tanyaForm, setTanyaForm, "Judul")} title="Bersihkan Format">🧹 Clear</button>
                  </div>
                  <textarea
                    id="JudulAdd"
                    name="Judul"
                    className="form-control"
                    rows="4"
                    style={{ borderTopLeftRadius: 0, borderTopRightRadius: 0 }}
                    placeholder="Ketik pertanyaan di sini..."
                    value={tanyaForm.Judul}
                    onChange={(e) => setTanyaForm({ Judul: e.target.value })}
                  ></textarea>
                </div>
              </div>
              <div className="modal-footer">
                <button className="btn btn-secondary" onClick={() => setShowAddModal(false)}>
                  Batal
                </button>
                <button className="btn btn-success" onClick={handleAddFaq}>
                  Simpan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDIT TANYA */}
      {showEditTanyaModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header admin-modal-header text-white">
                <h5 className="modal-title">Edit Pertanyaan</h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => {
                    setShowEditTanyaModal(false);
                    setActiveFaq(null);
                  }}
                ></button>
              </div>
              <div className="modal-body">
                <div className="mb-3">
                  <label className="form-label fw-semibold">Pertanyaan</label>
                  <div className="d-flex gap-1 mb-1 bg-light p-1 border rounded-top" style={{ borderBottom: "none" }}>
                    <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTMLGeneric("JudulEdit", "<b>", "</b>", tanyaForm, setTanyaForm, "Judul")} title="Teks Tebal"><strong>B</strong></button>
                    <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTMLGeneric("JudulEdit", "<i>", "</i>", tanyaForm, setTanyaForm, "Judul")} title="Teks Miring"><em>I</em></button>
                    <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTMLGeneric("JudulEdit", "<u>", "</u>", tanyaForm, setTanyaForm, "Judul")} title="Teks Garis Bawah"><u>U</u></button>
                    <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTMLGeneric("JudulEdit", "<br>", "", tanyaForm, setTanyaForm, "Judul")} title="Ganti Baris (Line Break)">↵ Break</button>
                    <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTMLGeneric("JudulEdit", "<p>", "</p>", tanyaForm, setTanyaForm, "Judul")} title="Paragraf">&para; Paragraph</button>
                    <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => clearTagsGeneric("JudulEdit", tanyaForm, setTanyaForm, "Judul")} title="Bersihkan Format">🧹 Clear</button>
                  </div>
                  <textarea
                    id="JudulEdit"
                    name="Judul"
                    className="form-control"
                    rows="4"
                    style={{ borderTopLeftRadius: 0, borderTopRightRadius: 0 }}
                    value={tanyaForm.Judul}
                    onChange={(e) => setTanyaForm({ Judul: e.target.value })}
                  ></textarea>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    setShowEditTanyaModal(false);
                    setActiveFaq(null);
                  }}
                >
                  Batal
                </button>
                <button className="btn btn-success" onClick={handleUpdateTanya}>
                  Simpan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDIT JAWAB */}
      {showEditJawabModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header admin-modal-header text-white">
                <h5 className="modal-title">Edit Jawaban</h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => {
                    setShowEditJawabModal(false);
                    setActiveFaq(null);
                    setActiveSub(null);
                  }}
                ></button>
              </div>
              <div className="modal-body">
                <div className="mb-3">
                  <label className="form-label fw-semibold">Jawaban</label>
                  <div className="d-flex gap-1 mb-1 bg-light p-1 border rounded-top" style={{ borderBottom: "none" }}>
                    <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTMLGeneric("JudulSub", "<b>", "</b>", jawabForm, setJawabForm, "JudulSub")} title="Teks Tebal"><strong>B</strong></button>
                    <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTMLGeneric("JudulSub", "<i>", "</i>", jawabForm, setJawabForm, "JudulSub")} title="Teks Miring"><em>I</em></button>
                    <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTMLGeneric("JudulSub", "<u>", "</u>", jawabForm, setJawabForm, "JudulSub")} title="Teks Garis Bawah"><u>U</u></button>
                    <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTMLGeneric("JudulSub", "<br>", "", jawabForm, setJawabForm, "JudulSub")} title="Ganti Baris (Line Break)">↵ Break</button>
                    <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTMLGeneric("JudulSub", "<p>", "</p>", jawabForm, setJawabForm, "JudulSub")} title="Paragraf">&para; Paragraph</button>
                    <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => clearTagsGeneric("JudulSub", jawabForm, setJawabForm, "JudulSub")} title="Bersihkan Format">🧹 Clear</button>
                  </div>
                  <textarea
                    id="JudulSub"
                    name="JudulSub"
                    className="form-control"
                    rows="6"
                    style={{ borderTopLeftRadius: 0, borderTopRightRadius: 0 }}
                    value={jawabForm.JudulSub}
                    onChange={(e) => setJawabForm({ JudulSub: e.target.value })}
                  ></textarea>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    setShowEditJawabModal(false);
                    setActiveFaq(null);
                    setActiveSub(null);
                  }}
                >
                  Batal
                </button>
                <button className="btn btn-success" onClick={handleUpdateJawab}>
                  Simpan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="card shadow-sm border-0">
        <div className="card-header bg-white d-flex justify-content-between align-items-center py-3">
          <h5 className="mb-0">Daftar Pertanyaan Yang Sering Ditanyakan (FAQ)</h5>
          <button className="btn btn-primary btn-sm" onClick={() => setShowAddModal(true)}>
            Tambah FAQ
          </button>
        </div>

        <div className="card-body">
          {/* Search box */}
          <div className="mb-3 w-25" style={{ minWidth: "250px" }}>
            <input
              type="text"
              className="form-control form-control-sm"
              placeholder="Cari FAQ..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="table-responsive">
            <table className="table table-bordered table-striped table-hover align-middle">
              <thead className="table-dark">
                <tr>
                  <th width="80">Urutan</th>
                  <th>Pertanyaan & Jawaban</th>
                  <th width="100">Status</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="3" className="text-center py-4">
                      Memuat data FAQ...
                    </td>
                  </tr>
                ) : filteredFaqs.length === 0 ? (
                  <tr>
                    <td colSpan="3" className="text-center py-4">
                      Tidak ada data FAQ ditemukan
                    </td>
                  </tr>
                ) : (
                  filteredFaqs.map((faq, index) => {
                    const relatedSub = getRelatedSub(faq.faqid);
                    const isActive = (faq.na || "N") !== "Y";

                    return (
                      <tr key={faq.id}>
                        {/* 1. URUTAN */}
                        <td>
                          <div className="d-flex flex-column align-items-center">
                            <button
                              className="btn btn-xs btn-outline-secondary p-0 px-1 mb-1"
                              style={{ fontSize: "9px", lineHeight: 1 }}
                              onClick={() => handleUpdateUrutan(faq, -1)}
                              title="Naikkan Urutan"
                            >
                              ▲
                            </button>
                            <span className="fw-semibold text-muted" style={{ fontSize: "12px" }}>
                              {faq.urutan}
                            </span>
                            <button
                              className="btn btn-xs btn-outline-secondary p-0 px-1 mt-1"
                              style={{ fontSize: "9px", lineHeight: 1 }}
                              onClick={() => handleUpdateUrutan(faq, 1)}
                              title="Turunkan Urutan"
                            >
                              ▼
                            </button>
                          </div>
                        </td>

                        {/* 2. PERTANYAAN & JAWABAN */}
                        <td>
                          <div className="mb-2 d-flex align-items-baseline">
                            <span className="badge bg-secondary me-2 flex-shrink-0">Pertanyaan</span>
                            <button
                              className="btn btn-link p-0 text-dark fw-bold text-decoration-none text-start align-baseline"
                              onClick={() => openEditTanya(faq)}
                              style={{ fontSize: "14px" }}
                            >
                              <i className="fa fa-edit text-muted me-1"></i>
                              <span dangerouslySetInnerHTML={{ __html: faq.judul || "" }} />
                            </button>
                          </div>
                          <div className="d-flex align-items-baseline">
                            <span className="badge bg-light text-dark border me-2 flex-shrink-0">Jawaban</span>
                            <button
                              className="btn btn-link p-0 text-muted text-decoration-none text-start align-baseline"
                              onClick={() => openEditJawab(faq)}
                              style={{ fontSize: "13px" }}
                            >
                              <i className="fa fa-edit text-muted me-1"></i>
                              <span dangerouslySetInnerHTML={{ __html: relatedSub ? (relatedSub.judul || "") : "Belum ada jawaban" }} />
                            </button>
                          </div>
                        </td>

                        {/* 3. STATUS */}
                        <td className="text-center">
                          <button
                            className={`btn btn-sm ${isActive ? "btn-success" : "btn-danger"}`}
                            onClick={() => toggleActiveStatus(faq)}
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
