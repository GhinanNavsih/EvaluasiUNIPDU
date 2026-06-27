import { useEffect, useState } from "react";
import { collection, getDocs, addDoc, updateDoc, doc, deleteDoc } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";

const generateUUID = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

const cleanLevelId = (levelid) => {
  if (!levelid) return "";
  const str = String(levelid);
  return str.replace(/Timestamp\(seconds=\d+,\s*nanoseconds=\d+\)\.?/g, "");
};

export default function MenuManagement() {
  const [mainMenus, setMainMenus] = useState([]);
  const [subMenus, setSubMenus] = useState([]);
  const [levels, setLevels] = useState([]);

  // Modal Visibility States
  const [showMainModal, setShowMainModal] = useState(false);
  const [showSubModal, setShowSubModal] = useState(false);

  // Edit States
  const [editMainId, setEditMainId] = useState(null);
  const [editSubId, setEditSubId] = useState(null);

  // Form States
  const [mainForm, setMainForm] = useState({ mainMenuId: "", nama: "", icon: "", urutan: 1, aktif: true });
  const [subForm, setSubForm] = useState({ mainMenuId: "", mainmenuid: "", nama: "", icon: "", link: "", urutan: 1, aktif: true, levelid: "" });

  // Selected Main Menu for Filtering Submenus
  const [selectedMainMenuId, setSelectedMainMenuId] = useState(null);
  const [selectedMainMenuNama, setSelectedMainMenuNama] = useState("");

  const loadData = async () => {
    try {
      // Load Main Menus
      const mainSnap = await getDocs(collection(db, "mainmenu"));
      const mainData = mainSnap.docs
        .map((item) => ({ ...item.data(), id: item.id }));
      console.log("Data Main Menu fetched:", mainData);
      setMainMenus(mainData.sort((a, b) => Number(a.urutan || 0) - Number(b.urutan || 0)));

      // Load Sub Menus
      const subSnap = await getDocs(collection(db, "menu"));
      const subData = subSnap.docs
        .map((item) => ({ ...item.data(), id: item.id }));
      console.log("Data Sub Menu fetched:", subData);
      setSubMenus(subData.sort((a, b) => Number(a.urutan || 0) - Number(b.urutan || 0)));

      // Load Levels
      const levelSnap = await getDocs(collection(db, "level"));
      const levelData = levelSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      setLevels(levelData.sort((a, b) => Number(a.levelid || 0) - Number(b.levelid || 0)));
    } catch (error) {
      console.error(error);
      Swal.fire("Gagal", "Gagal memuat data menu: " + error.message, "error");
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // --- MAIN MENU HANDLERS ---
  const resetMainForm = () => {
    setMainForm({ mainMenuId: "", nama: "", icon: "", urutan: 1, aktif: true });
    setEditMainId(null);
  };

  const handleMainChange = (e) => {
    const { name, value } = e.target;
    setMainForm({ ...mainForm, [name]: name === "aktif" ? value === "true" : value });
  };

  const saveMainMenu = async () => {
    let mainId = mainForm.mainMenuId || mainForm.mainmenuid;
    if (!editMainId && !mainId) {
      mainId = generateUUID();
    }
    if (!mainForm.nama) {
      return Swal.fire("Peringatan", "Nama Main Menu wajib diisi", "warning");
    }
    try {
      const payload = {
        ...mainForm,
        mainMenuId: mainId,
        mainmenuid: mainId,
        na: mainForm.aktif ? "N" : "Y"
      };
      if (editMainId) {
        await updateDoc(doc(db, "mainmenu", editMainId), payload);
        Swal.fire("Berhasil", "Main Menu berhasil diupdate", "success");
      } else {
        await addDoc(collection(db, "mainmenu"), payload);
        Swal.fire("Berhasil", "Main Menu berhasil ditambahkan", "success");
      }
      setShowMainModal(false);
      resetMainForm();
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", error.message, "error");
    }
  };

  const editMainMenu = (menu) => {
    setEditMainId(menu.id);
    const mainId = menu.mainMenuId || menu.mainmenuid || "";
    setMainForm({ 
      mainMenuId: mainId,
      mainmenuid: mainId,
      nama: menu.nama || "", 
      icon: menu.icon || "", 
      urutan: menu.urutan || 1,
      aktif: menu.na !== "Y"
    });
    setShowMainModal(true);
  };

  const deleteMainMenu = async (id) => {
    const result = await Swal.fire({
      title: "Hapus Main Menu?",
      text: "Sub menu yang terhubung mungkin tidak akan tampil.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Ya, Hapus",
      cancelButtonText: "Batal"
    });
    if (!result.isConfirmed) return;
    try {
      await deleteDoc(doc(db, "mainmenu", id));
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", error.message, "error");
    }
  };

  // --- SUB MENU HANDLERS ---
  const resetSubForm = () => {
    setSubForm({ mainMenuId: "", mainmenuid: "", nama: "", icon: "", link: "", urutan: 1, aktif: true, levelid: "" });
    setEditSubId(null);
  };

  const handleSubChange = (e) => {
    const { name, value } = e.target;
    setSubForm({ ...subForm, [name]: name === "aktif" ? value === "true" : value });
  };

  const saveSubMenu = async () => {
    const parentId = subForm.mainMenuId || subForm.mainmenuid;
    if (!subForm.nama || !parentId || !subForm.link) {
      return Swal.fire("Peringatan", "Semua field wajib diisi", "warning");
    }
    try {
      const payload = {
        ...subForm,
        mainMenuId: parentId,
        mainmenuid: parentId,
        na: subForm.aktif ? "N" : "Y"
      };
      if (editSubId) {
        await updateDoc(doc(db, "menu", editSubId), payload);
        Swal.fire("Berhasil", "Sub Menu berhasil diupdate", "success");
      } else {
        await addDoc(collection(db, "menu"), payload);
        Swal.fire("Berhasil", "Sub Menu berhasil ditambahkan", "success");
      }
      setShowSubModal(false);
      resetSubForm();
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", error.message, "error");
    }
  };

  const editSubMenu = (menu) => {
    setEditSubId(menu.id);
    const parentId = menu.mainMenuId || menu.mainmenuid || "";
    setSubForm({ 
      mainMenuId: parentId,
      mainmenuid: parentId,
      nama: menu.nama || "", 
      link: menu.link || "", 
      icon: menu.icon || "",
      urutan: menu.urutan || 1,
      aktif: menu.na !== "Y",
      levelid: cleanLevelId(menu.levelid)
    });
    setShowSubModal(true);
  };

  const deleteSubMenu = async (id) => {
    const result = await Swal.fire({
      title: "Hapus Sub Menu ini?",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Ya, Hapus",
      cancelButtonText: "Batal"
    });
    if (!result.isConfirmed) return;
    try {
      await deleteDoc(doc(db, "menu", id));
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", error.message, "error");
    }
  };

  const handleUpdateUrutan = async (collectionName, item, delta) => {
    try {
      let siblings = [];
      if (collectionName === "mainmenu") {
        siblings = [...mainMenus];
      } else {
        const parentId = item.mainMenuId || item.mainmenuid;
        siblings = subMenus.filter(s => {
          const sParent = s.mainMenuId || s.mainmenuid;
          return sParent && parentId && (sParent === parentId);
        });
      }

      const index = siblings.findIndex(s => s.id === item.id);
      if (index === -1) return;

      const targetIndex = index + delta;
      if (targetIndex < 0 || targetIndex >= siblings.length) return;

      const updatedSiblings = [...siblings];
      const temp = updatedSiblings[index];
      updatedSiblings[index] = updatedSiblings[targetIndex];
      updatedSiblings[targetIndex] = temp;

      for (let i = 0; i < updatedSiblings.length; i++) {
        await updateDoc(doc(db, collectionName, updatedSiblings[i].id), {
          urutan: i + 1
        });
      }

      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal memperbarui urutan: " + error.message, "error");
    }
  };

  const toggleActiveStatus = async (collectionName, item) => {
    const isCurrentlyActive = item.na !== "Y";
    const newNaValue = isCurrentlyActive ? "Y" : "N";
    try {
      await updateDoc(doc(db, collectionName, item.id), {
        na: newNaValue,
        aktif: !isCurrentlyActive
      });
      loadData();
      Swal.fire({
        title: "Berhasil",
        text: `Status berhasil diubah menjadi ${isCurrentlyActive ? "Tidak Aktif" : "Aktif"}`,
        icon: "success",
        timer: 1500,
        showConfirmButton: false
      });
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal memperbarui status aktif: " + error.message, "error");
    }
  };

  const getMainId = (m) => m.mainMenuId || m.mainmenuid || m.id;
  const getSubParentId = (s) => s.mainMenuId || s.mainmenuid;

  return (
      <div className="container-fluid">
        <h1 className="mb-4 fs-3">Pengaturan Menu & Sub Menu</h1>

        <div className="row">
          {/* MAIN MENU SECTION */}
          <div className="col-12 mb-4">
            <div className="card shadow-sm border-0">
              <div className="card-header bg-white d-flex justify-content-between align-items-center py-3">
                <h5 className="mb-0">Daftar Main Menu</h5>
                <button className="btn btn-primary btn-sm" onClick={() => { resetMainForm(); setShowMainModal(true); }}>
                  Tambah Main Menu
                </button>
              </div>
              <div className="card-body">
                <div className="table-responsive">
                  <table className="table table-bordered table-striped align-middle">
                    <thead className="table-dark">
                      <tr>
                        <th>Urutan</th>
                        <th>Nama</th>
                        <th>Icon</th>
                        <th>Aktif</th>
                        <th>Sub Menu</th>
                      </tr>
                    </thead>
                    <tbody>
                      {mainMenus.map((m, index) => {
                        const mId = getMainId(m);
                        const count = subMenus.filter(s => {
                          const sParent = getSubParentId(s);
                          return sParent && mId && (sParent === mId || sParent === m.id);
                        }).length;
                        const isSelected = selectedMainMenuId === mId;
                        return (
                           <tr key={m.id} className={isSelected ? "table-light fw-medium border-primary" : ""}>
                             <td>
                              <div className="d-flex flex-column align-items-center">
                                <button 
                                  className="btn btn-xs btn-outline-secondary p-0 px-1 mb-1" 
                                  style={{ fontSize: "9px", lineHeight: 1 }}
                                  onClick={() => handleUpdateUrutan("mainmenu", m, -1)}
                                  title="Naikkan Urutan"
                                >
                                  ▲
                                </button>
                                <button 
                                  className="btn btn-xs btn-outline-secondary p-0 px-1" 
                                  style={{ fontSize: "9px", lineHeight: 1 }}
                                  onClick={() => handleUpdateUrutan("mainmenu", m, 1)}
                                  title="Turunkan Urutan"
                                >
                                  ▼
                                </button>
                              </div>
                            </td>
                            <td>
                              <button className="btn btn-warning btn-sm me-2" onClick={() => editMainMenu(m)}>Edit</button>
                              {m.nama}
                            </td>
                            <td>{m.icon}</td>
                            <td>
                              <button 
                                className={`btn btn-sm ${m.na === "Y" ? "btn-danger" : "btn-success"}`}
                                onClick={() => toggleActiveStatus("mainmenu", m)}
                                title={m.na === "Y" ? "Klik untuk mengaktifkan" : "Klik untuk menonaktifkan"}
                              >
                                {m.na === "Y" ? "Tidak Aktif" : "Aktif"}
                              </button>
                            </td>
                            <td>
                              <button 
                                className={`btn btn-sm ${isSelected ? 'btn-success text-white' : 'btn-outline-primary'}`}
                                onClick={() => {
                                  setSelectedMainMenuId(mId);
                                  setSelectedMainMenuNama(m.nama);
                                }}
                              >
                                Lihat Sub Menu ({count})
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                      {mainMenus.length === 0 && (
                        <tr><td colSpan="5" className="text-center">Belum ada main menu</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          {/* SUB MENU SECTION */}
          {selectedMainMenuId && (
            <div className="col-12 mb-4">
              <div className="card shadow-sm border-0">
                <div className="card-header bg-white d-flex justify-content-between align-items-center py-3">
                  <h5 className="mb-0">Daftar Sub Menu untuk "{selectedMainMenuNama}"</h5>
                  <button 
                    className="btn btn-primary btn-sm" 
                    onClick={() => { 
                      resetSubForm(); 
                      setSubForm(prev => ({ ...prev, mainMenuId: selectedMainMenuId })); 
                      setShowSubModal(true); 
                    }}
                  >
                    Tambah Sub Menu
                  </button>
                </div>
                <div className="card-body">
                  <div className="table-responsive">
                    <table className="table table-bordered table-striped align-middle">
                      <thead className="table-dark">
                        <tr>
                          <th>Urutan</th>
                          <th>Nama</th>
                          <th>Link</th>
                          <th>Icon</th>
                          <th>Level ID</th>
                          <th>Aktif</th>
                        </tr>
                      </thead>
                      <tbody>
                        {subMenus
                          .filter(s => {
                            const sParent = getSubParentId(s);
                            return sParent && selectedMainMenuId && (sParent === selectedMainMenuId);
                          })
                          .map((s, index) => {
                            return (
                               <tr key={s.id}>
                                 <td>
                                  <div className="d-flex flex-column align-items-center">
                                    <button 
                                      className="btn btn-xs btn-outline-secondary p-0 px-1 mb-1" 
                                      style={{ fontSize: "9px", lineHeight: 1 }}
                                      onClick={() => handleUpdateUrutan("menu", s, -1)}
                                      title="Naikkan Urutan"
                                    >
                                      ▲
                                    </button>
                                    <button 
                                      className="btn btn-xs btn-outline-secondary p-0 px-1" 
                                      style={{ fontSize: "9px", lineHeight: 1 }}
                                      onClick={() => handleUpdateUrutan("menu", s, 1)}
                                      title="Turunkan Urutan"
                                    >
                                      ▼
                                    </button>
                                  </div>
                                </td>
                                <td>
                                  <button className="btn btn-warning btn-sm me-2" onClick={() => editSubMenu(s)}>Edit</button>
                                  {s.nama}
                                </td>
                                <td>{s.link}</td>
                                <td>{s.icon}</td>
                                <td>
                                   <span className="fw-medium text-primary">
                                     {s.levelid !== undefined && s.levelid !== null ? cleanLevelId(s.levelid) : "-"}
                                   </span>
                                   {s.levelid !== undefined && s.levelid !== null && cleanLevelId(s.levelid).trim() !== "" && (
                                     <>
                                       <br />
                                       <small className="text-muted" style={{ fontSize: "10.5px" }}>
                                         {cleanLevelId(s.levelid).split(".").filter(Boolean).map(id => {
                                           const found = levels.find(l => String(l.levelid) === String(id));
                                           return found ? found.nama : `Level ${id}`;
                                         }).join(", ")}
                                       </small>
                                     </>
                                   )}
                                 </td>
                                <td>
                                  <button 
                                    className={`btn btn-sm ${s.na === "Y" ? "btn-danger" : "btn-success"}`}
                                    onClick={() => toggleActiveStatus("menu", s)}
                                    title={s.na === "Y" ? "Klik untuk mengaktifkan" : "Klik untuk menonaktifkan"}
                                  >
                                    {s.na === "Y" ? "Tidak Aktif" : "Aktif"}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        {subMenus.filter(s => {
                          const sParent = getSubParentId(s);
                          return sParent && selectedMainMenuId && (sParent === selectedMainMenuId);
                        }).length === 0 && (
                          <tr><td colSpan="6" className="text-center">Belum ada sub menu untuk main menu ini</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* MODAL MAIN MENU */}
        {showMainModal && (
          <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
            <div className="modal-dialog modal-lg modal-dialog-centered">
              <div className="modal-content border-0 shadow">
                <div className="modal-header admin-modal-header text-white">
                  <h5 className="modal-title">{editMainId ? "Edit Main Menu" : "Tambah Main Menu"}</h5>
                  <button type="button" className="btn-close btn-close-white" onClick={() => { setShowMainModal(false); resetMainForm(); }}></button>
                </div>
                <div className="modal-body">
                  <div className="row">
                    <div className="col-md-12 mb-3">
                      <label className="form-label">Nama Main Menu</label>
                      <input type="text" name="nama" className="form-control" value={mainForm.nama} onChange={handleMainChange} />
                    </div>
                    <div className="col-md-4 mb-3">
                      <label className="form-label">Icon (ex: fas fa-users)</label>
                      <input type="text" name="icon" className="form-control" value={mainForm.icon} onChange={handleMainChange} />
                    </div>
                    <div className="col-md-4 mb-3">
                      <label className="form-label">Urutan</label>
                      <input type="number" name="urutan" className="form-control" value={mainForm.urutan} onChange={handleMainChange} />
                    </div>
                    <div className="col-md-4 mb-3">
                      <label className="form-label">Status Aktif</label>
                      <select name="aktif" className="form-select" value={mainForm.aktif} onChange={handleMainChange}>
                        <option value="true">Aktif</option>
                        <option value="false">Tidak Aktif</option>
                      </select>
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button className="btn btn-secondary" onClick={() => { setShowMainModal(false); resetMainForm(); }}>Batal</button>
                  <button className="btn btn-success" onClick={saveMainMenu}>Simpan</button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MODAL SUB MENU */}
        {showSubModal && (
          <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
            <div className="modal-dialog modal-lg modal-dialog-centered">
              <div className="modal-content border-0 shadow">
                <div className="modal-header admin-modal-header text-white">
                  <h5 className="modal-title">{editSubId ? "Edit Sub Menu" : "Tambah Sub Menu"}</h5>
                  <button type="button" className="btn-close btn-close-white" onClick={() => { setShowSubModal(false); resetSubForm(); }}></button>
                </div>
                <div className="modal-body">
                  <div className="row">
                    <div className="col-md-4 mb-3">
                      <label className="form-label">Pilih Main Menu</label>
                      <select name="mainMenuId" className="form-select" value={subForm.mainMenuId} onChange={handleSubChange}>
                        <option value="">-- Pilih --</option>
                        {mainMenus.map(m => (
                          <option key={m.id} value={getMainId(m)}>{m.nama}</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-4 mb-3">
                      <label className="form-label">Nama Sub Menu</label>
                      <input type="text" name="nama" className="form-control" value={subForm.nama} onChange={handleSubChange} />
                    </div>
                    <div className="col-md-4 mb-3">
                      <label className="form-label">Link / URL</label>
                      <input type="text" name="link" className="form-control" value={subForm.link} onChange={handleSubChange} />
                    </div>
                    <div className="col-md-4 mb-3">
                      <label className="form-label">Icon (Opsional)</label>
                      <input type="text" name="icon" className="form-control" value={subForm.icon} onChange={handleSubChange} />
                    </div>
                    <div className="col-md-4 mb-3">
                      <label className="form-label">Urutan</label>
                      <input type="number" name="urutan" className="form-control" value={subForm.urutan} onChange={handleSubChange} />
                    </div>
                    <div className="col-md-4 mb-3">
                      <label className="form-label">Status Aktif</label>
                      <select name="aktif" className="form-select" value={subForm.aktif} onChange={handleSubChange}>
                        <option value="true">Aktif</option>
                        <option value="false">Tidak Aktif</option>
                      </select>
                    </div>
                    <div className="col-md-12 mb-3">
                      <label className="form-label fw-semibold">Hak Akses Level (Level ID)</label>
                      <div className="d-flex flex-wrap gap-3 p-2 bg-light border rounded">
                        {levels.map((lvl) => {
                          const lvlId = String(lvl.levelid);
                          const isChecked = subForm.levelid ? String(subForm.levelid).split(".").includes(lvlId) : false;

                          return (
                            <div key={lvl.id} className="form-check me-3">
                              <input
                                className="form-check-input"
                                type="checkbox"
                                id={`level-${lvlId}`}
                                checked={isChecked}
                                onChange={(e) => {
                                  let currentIds = subForm.levelid ? String(subForm.levelid).split(".").filter(Boolean) : [];
                                  if (e.target.checked) {
                                    if (!currentIds.includes(lvlId)) {
                                      currentIds.push(lvlId);
                                    }
                                  } else {
                                    currentIds = currentIds.filter(id => id !== lvlId);
                                  }
                                  currentIds.sort((a, b) => Number(a) - Number(b));
                                  const newLevelIdStr = currentIds.length > 0 ? currentIds.join(".") + "." : "";
                                  setSubForm(prev => ({ ...prev, levelid: newLevelIdStr }));
                                }}
                              />
                              <label className="form-check-label" htmlFor={`level-${lvlId}`} style={{ cursor: "pointer" }}>
                                {lvl.nama} ({lvlId})
                              </label>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button className="btn btn-secondary" onClick={() => { setShowSubModal(false); resetSubForm(); }}>Batal</button>
                  <button className="btn btn-success" onClick={saveSubMenu}>Simpan</button>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>
  );
}