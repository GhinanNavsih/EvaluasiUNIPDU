import { useState, useEffect, useRef } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import { collection, getDocs, getDoc, doc, setDoc, updateDoc, query, where } from "firebase/firestore";
import { db } from "../../firebase/config";
import { hashPassword } from "../../utils/hash";
import Swal from "sweetalert2";
import CryptoJS from "crypto-js";
import { 
  FaUser, FaLock, FaChevronLeft, FaPhoneAlt, FaEnvelope, 
  FaGraduationCap, FaMapMarkerAlt, FaCalendarAlt, FaSchool, 
  FaKey, FaSyncAlt, FaArrowRight, FaCheckCircle, FaExclamationTriangle
} from "react-icons/fa";
import "./Login.css";

export default function Register() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const refid = searchParams.get("refid") || "";

  // Helper to generate self-service token
  const generateTokenId = () => {
    const randomDigits = Math.floor(10000 + Math.random() * 90000); // 5 digit angka saja
    return `TKNMAN${randomDigits}`;
  };

  // Data Lists
  const [periods, setPeriods] = useState([]);
  const [fakultas, setFakultas] = useState([]);
  const [prodis, setProdis] = useState([]);
  const [sources, setSources] = useState([]);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);

  // Success view state
  const [successData, setSuccessData] = useState(null);

  // Form inputs
  const [form, setForm] = useState({
    pmbperiodid: "",
    prodiid1: "",
    prodiid2: "",
    sumberids: [],
    nama: "",
    kelamin: "",
    tempatlahir: "",
    birthDay: "",
    birthMonth: "",
    birthYear: "",
    alamat: "",
    telepon: "",
    email: "",
    asalsekolah: "",
    tokenid: refid || generateTokenId(),
    captchaInput: ""
  });

  // Captcha state
  const [captchaCode, setCaptchaCode] = useState("");
  const captchaCanvasRef = useRef(null);

  // Fallback Sources
  const fallbackSources = [
    { id: "1", sumberid: "1", nama: "Website Unipdu" },
    { id: "2", sumberid: "2", nama: "Brosur" },
    { id: "3", sumberid: "3", nama: "Expo" },
    { id: "4", sumberid: "4", nama: "Orang Tua" },
    { id: "5", sumberid: "5", nama: "Guru Sekolah" },
    { id: "6", sumberid: "6", nama: "Teman/Saudara" },
    { id: "7", sumberid: "7", nama: "Facebook" },
    { id: "8", sumberid: "8", nama: "Instagram" },
    { id: "9", sumberid: "9", nama: "X/Twitter" },
    { id: "10", sumberid: "10", nama: "Alumni Unipdu" },
    { id: "11", sumberid: "11", nama: "TikTok" }
  ];

  // Shuffle helper to randomize arrays
  const shuffleArray = (array) => {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  };

  // Get dynamic select class name depending on value selection
  const getSelectClass = (value) => {
    return `form-select py-2 ${value === "" ? "select-placeholder" : "select-filled"}`;
  };

  // Load configuration and data
  const loadData = async () => {
    try {
      setInitialLoading(true);

      // 1. Load active PMB Periods (where na !== "Y")
      const periodSnap = await getDocs(collection(db, "pmbperiod"));
      const periodList = periodSnap.docs
        .map((doc) => ({ id: doc.id, ...doc.data() }))
        .filter((p) => p.na !== "Y");
      setPeriods(periodList);

      // 2. Load active Fakultas (where na !== "Y")
      const fakSnap = await getDocs(collection(db, "fakultas"));
      const fakList = fakSnap.docs
        .map((doc) => ({ id: doc.id, ...doc.data() }))
        .filter((f) => f.na !== "Y");
      setFakultas(fakList);

      // 3. Load active Prodi (where na !== "Y")
      const prodiSnap = await getDocs(collection(db, "prodi"));
      const prodiList = prodiSnap.docs
        .map((doc) => ({ id: doc.id, ...doc.data() }))
        .filter((p) => p.na !== "Y");
      setProdis(prodiList);

      // 4. Load Media sources (where na !== "Y")
      const sourceSnap = await getDocs(collection(db, "sumber"));
      const sourceList = sourceSnap.docs
        .map((doc) => ({ id: doc.id, ...doc.data() }))
        .filter((s) => s.na !== "Y");
      
      if (sourceList.length === 0) {
        setSources(shuffleArray(fallbackSources));
      } else {
        setSources(shuffleArray(sourceList));
      }

      // Pre-select first active period if available
      if (periodList.length > 0) {
        setForm(prev => ({ ...prev, pmbperiodid: periodList[0].pmbperiodid || periodList[0].id }));
      }

    } catch (error) {
      console.error("Gagal memuat data konfigurasi pendaftaran:", error);
      Swal.fire("Error", "Gagal memuat pilihan pendaftaran: " + error.message, "error");
      setSources(fallbackSources);
    } finally {
      setInitialLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Generate Captcha Code
  const generateCaptcha = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "";
    for (let i = 0; i < 4; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setCaptchaCode(code);
    setForm(prev => ({ ...prev, captchaInput: "" }));
  };

  // Generate Captcha on mount / successData reset
  useEffect(() => {
    if (!successData && !initialLoading) {
      generateCaptcha();
    }
  }, [successData, initialLoading]);

  // Render Captcha to Canvas
  useEffect(() => {
    if (!successData && captchaCode) {
      const canvas = captchaCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        // Background color with gradient
        const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
        grad.addColorStop(0, "#f8fafc");
        grad.addColorStop(1, "#f1f5f9");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        // Random lines for distortion (reduced count and lighter for better readability)
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 1.2;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(Math.random() * canvas.width, Math.random() * canvas.height);
          ctx.lineTo(Math.random() * canvas.width, Math.random() * canvas.height);
          ctx.stroke();
        }

        // Draw alphanumeric characters with rotation
        ctx.font = "bold 28px sans-serif";
        ctx.textBaseline = "middle";
        ctx.textAlign = "center";
        
        for (let i = 0; i < captchaCode.length; i++) {
          const charWidth = canvas.width / captchaCode.length;
          const x = charWidth * i + charWidth / 2;
          const y = canvas.height / 2 + (Math.random() * 4 - 2);
          const angle = (Math.random() * 16 - 8) * Math.PI / 180; // subtle angle
          
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(angle);
          
          // Clear high contrast dark blue/charcoal colors for maximum readability
          ctx.fillStyle = i % 2 === 0 ? "#1e293b" : "#0f172a";
          ctx.fillText(captchaCode[i], 0, 0);
          ctx.restore();
        }
      }
    }
  }, [captchaCode, successData]);

  // Date lists generator
  const days = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, "0"));
  const months = [
    { num: "01", name: "Januari" },
    { num: "02", name: "Februari" },
    { num: "03", name: "Maret" },
    { num: "04", name: "April" },
    { num: "05", name: "Mei" },
    { num: "06", name: "Juni" },
    { num: "07", name: "Juli" },
    { num: "08", name: "Agustus" },
    { num: "09", name: "September" },
    { num: "10", name: "Oktober" },
    { num: "11", name: "November" },
    { num: "12", name: "Desember" }
  ];
  const currentYear = new Date().getFullYear();
  const maxYear = currentYear - 10;
  const minYear = maxYear - 50;
  const years = Array.from({ length: maxYear - minYear + 1 }, (_, i) => String(maxYear - i));

  // Handle Input Changes
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    
    // Telepon input sanitization
    if (name === "telepon") {
      const sanitized = value.replace(/[^0-9-]/g, "");
      setForm(prev => ({ ...prev, [name]: sanitized }));
      return;
    }

    setForm(prev => ({ ...prev, [name]: value }));
  };

  // Handle Source Checkbox Changes
  const handleCheckboxChange = (srcId) => {
    setForm(prev => {
      const current = [...prev.sumberids];
      if (current.includes(srcId)) {
        return { ...prev, sumberids: current.filter(id => id !== srcId) };
      } else {
        return { ...prev, sumberids: [...current, srcId] };
      }
    });
  };

  // Main Submit Handler
  const handleRegister = async (e) => {
    e.preventDefault();

    // 1. Frontend validation checks
    if (
      !form.pmbperiodid || !form.prodiid1 || !form.nama.trim() || 
      !form.kelamin || !form.tempatlahir.trim() || !form.birthDay || 
      !form.birthMonth || !form.birthYear || !form.alamat.trim() || 
      !form.telepon.trim() || !form.email.trim() || !form.asalsekolah.trim() || 
      !form.captchaInput.trim()
    ) {
      Swal.fire({
        icon: "warning",
        title: "Perhatian",
        text: "Seluruh kolom bertanda bintang (*) dan Captcha wajib diisi dengan benar!",
        confirmButtonColor: "#C82840",
      });
      return;
    }

    // 2. Captcha verification
    if (form.captchaInput.trim().toUpperCase() !== captchaCode) {
      Swal.fire({
        icon: "error",
        title: "Kode Unik Kurang Tepat",
        text: "Kode unik (Captcha) yang dimasukkan salah. Silakan coba kembali!",
        confirmButtonColor: "#C82840",
      });
      generateCaptcha();
      return;
    }

    try {
      setLoading(true);

      // 3. Date assembly & formatting
      const birthDateString = `${form.birthYear}-${form.birthMonth}-${form.birthDay}`;
      const birthDateDash = `${form.birthDay}-${form.birthMonth}-${form.birthYear}`; // DD-MM-YYYY
      const birthDatePlain = `${form.birthDay}${form.birthMonth}${form.birthYear}`; // DDMMYYYY (plain password)

      // 4. Token validation logic
      let verifiedTokenId = form.tokenid.trim().toUpperCase();
      let potongan = 0;

      if (!verifiedTokenId) {
        // Generate Token Mandiri jika kosong
        verifiedTokenId = generateTokenId();
      }

      if (verifiedTokenId) {
        if (verifiedTokenId.startsWith("TKNAFF")) {
          // Affiliate token validation
          const affDocSnap = await getDoc(doc(db, "token_afiliasi", verifiedTokenId));
          if (!affDocSnap.exists() || affDocSnap.data().na === "Y") {
            Swal.fire({
              icon: "error",
              title: "Kode Pendaftaran Tidak Valid",
              text: "Kode pendaftaran afiliasi tidak aktif atau tidak valid!",
              confirmButtonColor: "#C82840",
            });
            setLoading(false);
            return;
          }
          potongan = Number(affDocSnap.data().potongan || 0);
        } else if (verifiedTokenId.startsWith("TKNMAN")) {
          // Token mandiri, tidak perlu divalidasi ke Firestore
          potongan = 0;
        } else {
          // Standard token validation
          const tokDocSnap = await getDoc(doc(db, "token", verifiedTokenId));
          if (!tokDocSnap.exists()) {
            Swal.fire({
              icon: "error",
              title: "Kode Pendaftaran Tidak Ditemukan",
              text: "Kode pendaftaran token tidak ditemukan!",
              confirmButtonColor: "#C82840",
            });
            setLoading(false);
            return;
          }
          const tokData = tokDocSnap.data();
          if (tokData.status !== "N") {
            Swal.fire({
              icon: "error",
              title: "Kode Pendaftaran Sudah Digunakan",
              text: "Kode pendaftaran token ini sudah digunakan sebelumnya!",
              confirmButtonColor: "#C82840",
            });
            setLoading(false);
            return;
          }
          if (tokData.pmbperiodid && tokData.pmbperiodid !== form.pmbperiodid) {
            Swal.fire({
              icon: "error",
              title: "Kode Pendaftaran Tidak Cocok",
              text: "Kode pendaftaran ini tidak berlaku untuk Jalur Pendaftaran yang Anda pilih!",
              confirmButtonColor: "#C82840",
            });
            setLoading(false);
            return;
          }
          potongan = Number(tokData.potongan || 0);
        }
      }

      // 5. Generate PMBID using pmbperiodid followed by 5 random digits (total 9 characters)
      const pmbSnap = await getDocs(collection(db, "pmb"));
      const existingIds = pmbSnap.docs.map((doc) => String(doc.data().pmbid || doc.id));
      
      let generatedPmbId = "";
      let attempts = 0;
      do {
        const randomDigits = Math.floor(10000 + Math.random() * 90000); // 5 digits (e.g. 43987)
        generatedPmbId = `${form.pmbperiodid}${randomDigits}`;
        attempts++;
      } while (existingIds.includes(generatedPmbId) && attempts < 100);

      // 6. Registration pricing & fee calculation
      const periodDocSnap = await getDoc(doc(db, "pmbperiod", form.pmbperiodid));
      if (!periodDocSnap.exists()) {
        Swal.fire("Error", "Jalur Pendaftaran terpilih tidak aktif", "error");
        setLoading(false);
        return;
      }
      const periodData = periodDocSnap.data();
      const totalPendaftaran = Number(periodData.totalpendaftaran || 0);
      const sudahUjian = periodData.ujian === "N" ? "Y" : "N";

      // Query prodi 1 additional cost
      let prodiBiayaDaftar = 0;
      const prodiDocSnap = await getDoc(doc(db, "prodi", form.prodiid1));
      if (prodiDocSnap.exists()) {
        prodiBiayaDaftar = Number(prodiDocSnap.data().biayadaftar || 0);
      }

      const totalBiayaDaftar = totalPendaftaran + prodiBiayaDaftar - potongan;
      const totalPotonganDaftar = totalPendaftaran - potongan;
      
      let sudahBayar = "N";
      let finalBiayaDaftar = totalBiayaDaftar;

      if (totalPendaftaran === 0 || totalPotonganDaftar <= 0) {
        sudahBayar = "Y";
        finalBiayaDaftar = 0;
      }

      // 7. Format sources string like `.1.3.`
      const formattedSumberId = form.sumberids.length > 0 ? `.${form.sumberids.join(".")}.` : "0";

      // 8. Encrypt passwords
      // pmb.password gets 15-char md5 hash of DD-MM-YYYY birth date
      const passwordPmb = CryptoJS.MD5(birthDateDash).toString().substring(0, 15);
      // students.passwordHash gets PBKDF2 hash of DDMMYYYY
      const passwordStudentHash = hashPassword(birthDatePlain);

      // 9. Construct PMB document payload
      const pmbPayload = {
        pmbid: generatedPmbId,
        username: generatedPmbId,
        password: passwordPmb,
        pmbperiodid: form.pmbperiodid,
        pilihan1: form.prodiid1,
        pilihan2: form.prodiid2 || "NULL",
        nama: form.nama.toUpperCase(),
        kelamin: form.kelamin,
        tempatlahir: form.tempatlahir.toUpperCase(),
        tanggallahir: new Date(birthDateString), // Timestamp
        alamat: form.alamat.toUpperCase(),
        telepon: form.telepon,
        email: form.email.toLowerCase(),
        asalsekolah: form.asalsekolah.toUpperCase(),
        tanggalbuat: new Date(), // Timestamp
        tokenid: verifiedTokenId,
        sudahbayar: sudahBayar,
        biayadaftar: finalBiayaDaftar,
        totalbayar: 0,
        sudahujian: sudahUjian,
        sumberid: formattedSumberId,
        kodeid: "SISFO",
        na: "N",
        // Default NULL/empty fields representing complete schema
        rtasal: "NULL",
        trxid: "NULL",
        prodiasalpt: "NULL",
        kotaasal: "NULL",
        hasilujian: "NULL",
        programid: "NULL",
        cetakkartu: 0,
        lulusujian: "NULL",
        statusmundur: "N",
        referenceid: "NULL",
        tinggibadan: "NULL",
        pilihan3: "NULL",
        snaptoken: "NULL",
        warganegara: "NULL",
        kodeposasal: "NULL",
        emailortu: "NULL",
        pekerjaanayah: "NULL",
        tanggalbayar: "NULL",
        nomerujian: "NULL",
        n_indonesia: "NULL",
        totalbiaya: 0,
        loginbuat: "NULL",
        negara: "NULL",
        pendidikanterakhir: "NULL",
        handphoneortu: "NULL",
        rt: "NULL",
        pmbref: "NULL",
        pmbformjualid: "NULL",
        catatandispensasi: "NULL",
        kota: "NULL",
        alamatsekolah: "NULL",
        negaraortu: "NULL",
        tanggalsetoranmhsw: "NULL",
        ujiantulis: "N",
        bipotid: "NULL",
        mhswid: "NULL",
        bidikmisi: "N",
        jurusansekolah: "NULL",
        statussipil: "NULL",
        syarat: "NULL",
        loginbayar: "NULL",
        propinsiasal: "NULL",
        pekerjaanibu: "NULL",
        kotasekolah: "NULL",
        dispensasiid: "NULL",
        prodiid: "",
        rwasal: "NULL",
        alamatortu: "NULL",
        golongandarah: "NULL",
        loginbayarregistrasi: "NULL",
        statusawalid: "NULL",
        buktisetoranmhsw: "NULL",
        negaraasal: "NULL",
        rtortu: "NULL",
        lulusasalpt: "NULL",
        tahunlulus: "NULL",
        ruangid: "NULL",
        tanggallulus: "NULL",
        kodepos: "NULL",
        namaibu: "NULL",
        propinsi: "NULL",
        jenissekolahid: "NULL",
        n_matematika: "NULL",
        gaji: "NULL",
        agama: "NULL",
        pssbid: "",
        transaction_status: "NULL",
        catatan: "NULL",
        payment_type: "NULL",
        pendidikanayah: "NULL",
        harga: 0,
        namaayah: "NULL",
        n_inggris: "NULL",
        agamaibu: "NULL",
        mhswpindahanid: 0,
        kodeposortu: "NULL",
        kotaortu: "NULL",
        handphone: "NULL",
        detailnilai: "NULL",
        tanggalaktif: "NULL",
        hidupibu: "NULL",
        teleponasal: "NULL",
        hidupayah: "NULL",
        asalpt: "NULL",
        juduldispensasi: "NULL",
        loginlulus: "NULL",
        alamatasal: "NULL",
        waktusnaptoken: "NULL",
        gradenilai: "NULL",
        propinsiortu: "NULL",
        n_ipa: "NULL",
        tanggalujian: "NULL",
        beratbadan: "NULL",
        dispensasi: "N",
        tgllulusasalpt: "NULL",
        rwortu: "NULL",
        kebangsaan: "NULL",
        pendidikanibu: "NULL",
        buktisetoran: "NULL",
        agamaayah: "NULL",
        nilaisekolah: "NULL",
        nomersurat: "NULL",
        nilaiujian: 0,
        pmbformulirid: "NULL",
        syaratlengkap: "N",
        loginaktif: "NULL",
        rw: "NULL"
      };

      // 10. Construct Student login credential payload
      const newStudentDocId = "std_" + Date.now();
      const studentPayload = {
        pmbid: generatedPmbId,
        username: generatedPmbId,
        passwordHash: passwordStudentHash,
        aktif: true
      };

      // 11. Write documents in Firestore transaction-like block
      await setDoc(doc(db, "pmb", generatedPmbId), pmbPayload);
      await setDoc(doc(db, "students", newStudentDocId), studentPayload);

      // Send credentials to student's email via Firebase Trigger Email extension
      try {
        await setDoc(doc(collection(db, "mail")), {
          to: form.email.toLowerCase(),
          message: {
            subject: `[PMB Unipdu] Akun Pendaftaran Calon Mahasiswa Baru - ${generatedPmbId}`,
            text: `Halo ${form.nama.toUpperCase()},\n\nPendaftaran Anda di PMB Unipdu Jombang telah berhasil!\nBerikut adalah rincian akun Anda untuk masuk ke sistem:\n\nPMBID (Username) : ${generatedPmbId}\nPassword         : ${birthDatePlain}\n\nSilakan masuk ke sistem untuk memantau status kelulusan, melakukan pembayaran, atau mengunggah berkas.\n\nTerima kasih,\nPanitia PMB Unipdu`,
            html: `
              <div style="font-family: sans-serif; padding: 20px; line-height: 1.6; max-width: 600px; margin: auto; border: 1px solid #e5e7eb; border-radius: 12px;">
                <h2 style="color: #C82840; border-bottom: 2px solid #C82840; padding-bottom: 10px;">Pendaftaran PMB Unipdu Berhasil</h2>
                <p>Halo <strong>${form.nama.toUpperCase()}</strong>,</p>
                <p>Pendaftaran Anda di sistem Penerimaan Mahasiswa Baru (PMB) Universitas Pesantren Tinggi Darul 'Ulum (Unipdu) Jombang telah sukses disimpan.</p>
                <div style="background-color: #f3f4f6; padding: 15px; border-radius: 8px; margin: 20px 0;">
                  <p style="margin: 0 0 8px 0;"><strong>Rincian Kredensial Akun Anda:</strong></p>
                  <table style="width: 100%;">
                    <tr>
                      <td style="width: 140px; font-weight: bold;">Username / PMBID</td>
                      <td>: <span style="font-size: 16px; font-weight: bold; color: #C82840;">${generatedPmbId}</span></td>
                    </tr>
                    <tr>
                      <td style="font-weight: bold;">Password</td>
                      <td>: <span style="font-size: 16px; font-weight: bold; color: #1e3a8a;">${birthDatePlain}</span></td>
                    </tr>
                  </table>
                </div>
                <p>Simpan kredensial ini baik-baik. Gunakan data di atas untuk memeriksa status kelulusan, mencetak formulir, mengunggah berkas, atau melakukan pembayaran pendaftaran.</p>
                <hr style="border: 0; border-top: 1px solid #e5e7eb; margin: 20px 0;" />
                <p style="font-size: 12px; color: #6b7280; text-align: center;">Email ini dikirim otomatis oleh sistem PMB Unipdu Jombang.</p>
              </div>
            `
          }
        });
      } catch (emailErr) {
        console.error("Gagal mengirim email kredensial:", emailErr);
      }

      // 12. If standard token used, mark it as consumed (exclude TKNMAN and TKNAFF)
      if (form.tokenid.trim() && !verifiedTokenId.startsWith("TKNAFF") && !verifiedTokenId.startsWith("TKNMAN")) {
        await updateDoc(doc(db, "token", form.tokenid.trim().toUpperCase()), {
          status: "Y"
        });
      }

      // 13. Trigger SweetAlert Success and redirect or show details
      Swal.fire({
        icon: "success",
        title: "Pendaftaran Berhasil!",
        text: "Data pendaftaran Anda telah sukses disimpan.",
        timer: 3000,
        showConfirmButton: false
      });

      setSuccessData({
        pmbid: generatedPmbId,
        password: birthDatePlain,
        nama: form.nama.toUpperCase()
      });

    } catch (error) {
      console.error("Gagal melakukan pendaftaran mahasiswa baru:", error);
      Swal.fire({
        icon: "error",
        title: "Pendaftaran Gagal",
        text: "Terjadi kesalahan: " + error.message,
        confirmButtonColor: "#C82840"
      });
      generateCaptcha();
    } finally {
      setLoading(false);
    }
  };

  // Render Loader
  if (initialLoading) {
    return (
      <div className="d-flex flex-column justify-content-center align-items-center bg-light" style={{ minHeight: "100vh", width: "100vw" }}>
        <div className="spinner-border text-danger" role="status" style={{ width: "3.5rem", height: "3.5rem" }}>
          <span className="visually-hidden">Loading...</span>
        </div>
        <p className="mt-3 text-muted fw-bold">Memuat Formulir Pendaftaran...</p>
      </div>
    );
  }

  // Render SUCCESS Screen (Layar Selamat)
  if (successData) {
    return (
      <div className="login-wrapper d-flex justify-content-center align-items-center py-5">
        <div className="container" style={{ maxWidth: "800px" }}>
          
          <div className="alert alert-success border-0 shadow-sm d-flex align-items-center p-4 mb-4" style={{ borderRadius: "12px", backgroundColor: "#d1e7dd", color: "#0f5132" }}>
            <FaCheckCircle className="fs-1 me-3 text-success flex-shrink-0" />
            <div>
              <h4 className="alert-heading fw-bold mb-1">Selamat, Pendaftaran Anda Berhasil!</h4>
              <p className="mb-0 text-secondary-50">Data pendaftaran Calon Mahasiswa Baru atas nama <strong>{successData.nama}</strong> telah tersimpan di sistem PMB Unipdu.</p>
            </div>
          </div>

          <div className="card border-0 shadow-lg" style={{ borderRadius: "16px", overflow: "hidden" }}>
            <div className="card-header text-white p-4 d-flex align-items-center justify-content-between" style={{ backgroundColor: "#C82840" }}>
              <div className="d-flex align-items-center">
                <FaGraduationCap className="fs-3 me-2" />
                <h5 className="mb-0 fw-bold">Rincian Akun Status Pendaftaran</h5>
              </div>
              <span className="badge bg-white text-danger fw-bold px-3 py-2 rounded-pill">AKTIF</span>
            </div>
            
            <div className="card-body p-4 bg-white">
              <div className="row g-4">
                <div className="col-12 col-md-6">
                  {/* PMBID Display Box */}
                  <div className="p-4 rounded-3 border border-pink h-100" style={{ backgroundColor: "#fdf2f4" }}>
                    <p className="text-uppercase text-muted fw-semibold mb-1" style={{ fontSize: "12.5px" }}>Username / PMBID</p>
                    <h1 className="fw-extrabold text-danger mb-0 tracking-tight" style={{ fontSize: "2.8rem" }}>{successData.pmbid}</h1>
                    <small className="text-muted d-block mt-2">Gunakan PMBID di atas untuk masuk ke akun Anda.</small>
                  </div>
                </div>

                <div className="col-12 col-md-6">
                  {/* Password Display Box */}
                  <div className="p-4 rounded-3 border border-primary h-100" style={{ backgroundColor: "#f0f7ff" }}>
                    <p className="text-uppercase text-muted fw-semibold mb-1" style={{ fontSize: "12.5px" }}>Password Anda</p>
                    <h1 className="fw-extrabold text-primary mb-0 tracking-tight" style={{ fontSize: "2.8rem" }}>{successData.password}</h1>
                    <small className="text-muted d-block mt-2">Password di atas dibuat otomatis dari tanggal lahir Anda (format: DDMMYYYY).</small>
                  </div>
                </div>
              </div>

              {/* Warning Reminder */}
              <div className="alert alert-warning border-0 mt-4 d-flex p-3" style={{ borderRadius: "10px", backgroundColor: "#fff8e6", color: "#664d03" }}>
                <FaExclamationTriangle className="fs-4 me-2.5 mt-0.5 text-warning flex-shrink-0" />
                <div style={{ fontSize: "13.5px" }}>
                  <strong className="d-block mb-1">PENTING - MOHON DIINGAT!</strong>
                  Catat atau simpan <strong>PMBID</strong> dan <strong>PASSWORD</strong> Anda baik-baik. Data kredensial ini diperlukan setiap saat Anda ingin memeriksa hasil kelulusan, melakukan verifikasi berkas, atau memantau status pembayaran di halaman utama PMB Unipdu.
                </div>
              </div>

              {/* Actions */}
              <div className="d-flex flex-column flex-sm-row justify-content-center gap-3 mt-4">
                <button 
                  onClick={() => {
                    const studentSession = {
                      id: "std_" + Date.now(),
                      pmbid: successData.pmbid,
                      username: successData.pmbid,
                      nama: successData.nama,
                      aktif: true
                    };
                    localStorage.setItem("studentUser", JSON.stringify(studentSession));
                    navigate("/student/dashboard");
                  }} 
                  className="btn btn-success px-4 py-2.5 fw-bold d-flex align-items-center justify-content-center"
                  style={{ borderRadius: "8px", fontSize: "14.5px" }}
                >
                  Lihat Status & Login <FaArrowRight className="ms-2" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Render FORM pendaftaran
  return (
    <div 
      className="flex-column py-4" 
      style={{ 
        minHeight: "100vh", 
        overflowY: "auto", 
        background: "#FFF8F9",
        color: "#1A070B",
        position: "relative"
      }}
    >
      {/* Background Decorative Blobs */}
      <div 
        style={{
          position: "fixed",
          top: "-100px",
          left: "-100px",
          width: "500px",
          height: "500px",
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(242,144,156,0.16) 0%, rgba(242,144,156,0.05) 50%, transparent 70%)",
          pointerEvents: "none",
          zIndex: 0
        }}
      />
      <div 
        style={{
          position: "fixed",
          bottom: "-120px",
          right: "-120px",
          width: "550px",
          height: "550px",
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(139,26,44,0.12) 0%, rgba(139,26,44,0.04) 50%, transparent 70%)",
          pointerEvents: "none",
          zIndex: 0
        }}
      />

      {/* Dynamic styles to ensure inputs' placeholders and select placeholders are soft and slightly faint */}
      <style>{`
        input::placeholder,
        textarea::placeholder {
          color: #94a3b8 !important; /* Slate-400 placeholder */
          opacity: 0.8 !important;
          font-weight: 400 !important;
        }
        .form-control, .form-select {
          border: 1px solid #cbd5e1 !important; /* Crisp slate-300 border */
          background-color: #ffffff !important; /* Solid white background */
          border-radius: 10px !important;
          font-size: 14px !important;
          color: #0f172a !important; /* Dark slate text */
          transition: border-color 0.2s, box-shadow 0.2s !important;
        }
        .form-control:focus, .form-select:focus {
          border-color: #C82840 !important;
          box-shadow: 0 0 0 3px rgba(200, 40, 64, 0.15) !important;
        }
        .input-group-text {
          border: 1px solid #cbd5e1 !important;
          background-color: #f8fafc !important; /* Clean background for icons */
          color: #475569 !important;
        }
        .form-label {
          color: #334155 !important; /* High contrast dark gray labels */
          font-weight: 700 !important;
          letter-spacing: 0.02em !important;
          font-size: 11.5px !important;
        }
        select.form-select.select-placeholder {
          color: #94a3b8 !important;
          opacity: 0.8 !important;
        }
        select.form-select.select-filled {
          color: #0f172a !important;
          opacity: 1 !important;
        }
        select.form-select option {
          color: #0f172a !important;
          background-color: #ffffff !important;
        }
      `}</style>

      {/* Banner / Header */}
      <div className="container mb-4 position-relative" style={{ maxWidth: "1200px", zIndex: 1 }}>
        <div className="card text-white border-0 shadow-sm" style={{ background: "linear-gradient(135deg, #C82840 0%, #8B1A2C 100%)", borderRadius: "20px", boxShadow: "0 10px 30px rgba(200, 40, 64, 0.15)" }}>
          <div className="card-body p-4 d-flex flex-column flex-md-row justify-content-between align-items-md-center">
            <div>
              <h3 className="fw-bold mb-1 d-flex align-items-center" style={{ letterSpacing: "-0.5px" }}>
                <FaGraduationCap className="me-2" />
                Formulir Pendaftaran Mahasiswa Baru
              </h3>
              <p className="mb-0 text-white-50 small">
                Silakan isi data Calon Mahasiswa Baru secara lengkap dan benar.
              </p>
            </div>
            <div className="mt-3 mt-md-0">
              <span className="text-white-50 me-3 small">Sudah pernah daftar?</span>
              <button 
                onClick={() => navigate("/")} 
                className="btn btn-light btn-sm fw-bold px-4 py-2 border-0"
                style={{ borderRadius: "10px", color: "#C82840", boxShadow: "0 4px 12px rgba(0,0,0,0.15)" }}
              >
                Cek Status Di Sini <FaArrowRight className="ms-2" size={10} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Form Area */}
      <div className="container mb-5 position-relative" style={{ maxWidth: "1200px", zIndex: 1 }}>
        <div className="card shadow-sm" style={{ borderRadius: "20px", overflow: "hidden", border: "1px solid rgba(200, 40, 64, 0.18)", boxShadow: "0 10px 30px rgba(140, 20, 40, 0.04)" }}>
          <div className="card-header py-3.5 px-4" style={{ background: "linear-gradient(to right, #FEF1F3, #FCDDE2)", borderBottom: "1px solid rgba(200, 40, 64, 0.15)" }}>
            <h5 className="mb-0 fw-bold d-flex align-items-center" style={{ fontSize: "16.5px", letterSpacing: "0.2px", color: "#8B1A2C" }}>
              <FaKey className="text-danger me-2" /> Pilihan Jalur, Program Studi, & Data Pribadi
            </h5>
          </div>

          <form onSubmit={handleRegister} className="card-body p-4 bg-white">
            <div className="row g-4">
              
              {/* LEFT COLUMN: Jalur, Prodi & Sumber Info */}
              <div className="col-12 col-lg-6 pr-lg-4" style={{ borderRight: "1px solid #cbd5e1" }}>
                <h5 className="fw-bold text-dark mb-4 pb-2 border-bottom d-flex align-items-center" style={{ fontSize: "15px" }}>
                  <span className="rounded-circle d-inline-flex justify-content-center align-items-center me-2 fw-bold" style={{ width: "22px", height: "22px", fontSize: "11px", backgroundColor: "rgba(200, 40, 64, 0.1)", color: "#C82840" }}>1</span>
                  <span style={{ color: "#8B1A2C" }}>Pilihan Pendaftaran (* Wajib diisi)</span>
                </h5>

                {/* Pilihan Jalur */}
                <div className="mb-4">
                  <label htmlFor="pmbperiodid" className="form-label fw-bold text-muted small mb-1.5">JALUR PENDAFTARAN *</label>
                  <select
                    id="pmbperiodid"
                    name="pmbperiodid"
                    className={getSelectClass(form.pmbperiodid)}
                    value={form.pmbperiodid}
                    onChange={(e) => {
                      handleInputChange(e);
                      e.target.setCustomValidity("");
                    }}
                    onInvalid={(e) => e.target.setCustomValidity("Tidak Boleh Kosong..!!")}
                    disabled={loading}
                    required
                  >
                    <option value="">Pilih Jalur Pendaftaran</option>
                    {periods.map((p) => (
                      <option key={p.id} value={p.pmbperiodid || p.id}>
                        {p.nama}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Prodi Pilihan 1 */}
                <div className="mb-4">
                  <label htmlFor="prodiid1" className="form-label fw-bold text-muted small mb-1.5">PROGRAM STUDI PILIHAN PERTAMA *</label>
                  <select
                    id="prodiid1"
                    name="prodiid1"
                    className={getSelectClass(form.prodiid1)}
                    value={form.prodiid1}
                    onChange={(e) => {
                      handleInputChange(e);
                      e.target.setCustomValidity("");
                    }}
                    onInvalid={(e) => e.target.setCustomValidity("Tidak Boleh Kosong..!!")}
                    disabled={loading}
                    required
                  >
                    <option value="">Pilih Program Studi Pertama</option>
                    {fakultas.map((fak) => {
                      const prodiFak = prodis.filter(p => String(p.fakultasid) === String(fak.fakultasid || fak.id));
                      if (prodiFak.length === 0) return null;
                      return (
                        <optgroup key={fak.id} label={fak.nama}>
                          {prodiFak.map((prod) => (
                            <option key={prod.id} value={prod.prodiid || prod.id}>
                              {prod.nama}
                            </option>
                          ))}
                        </optgroup>
                      );
                    })}
                  </select>
                </div>

                {/* Prodi Pilihan 2 */}
                <div className="mb-4">
                  <label htmlFor="prodiid2" className="form-label fw-bold text-muted small mb-1.5">PROGRAM STUDI PILIHAN KEDUA (OPTIONAL)</label>
                  <select
                    id="prodiid2"
                    name="prodiid2"
                    className={getSelectClass(form.prodiid2)}
                    value={form.prodiid2}
                    onChange={handleInputChange}
                    disabled={loading}
                  >
                    <option value="">Pilih Program Studi Kedua (Tidak Wajib)</option>
                    {fakultas.map((fak) => {
                      const prodiFak = prodis.filter(p => String(p.fakultasid) === String(fak.fakultasid || fak.id));
                      if (prodiFak.length === 0) return null;
                      return (
                        <optgroup key={fak.id} label={fak.nama}>
                          {prodiFak.map((prod) => (
                            <option key={prod.id} value={prod.prodiid || prod.id}>
                              {prod.nama}
                            </option>
                          ))}
                        </optgroup>
                      );
                    })}
                  </select>
                </div>

                {/* Sumber Informasi */}
                <div className="mb-4">
                  <label className="form-label fw-bold text-muted small mb-2 d-block">
                    DARI MANAKAH ANDA MENGETAHUI UNIPDU JOMBANG? (BISA PILIH LEBIH DARI SATU)
                  </label>
                  <div className="p-3 bg-light rounded-3" style={{ maxHeight: "230px", overflowY: "auto" }}>
                    <div className="row g-2">
                      {sources.map((src) => {
                        const srcId = String(src.sumberid || src.id);
                        const isChecked = form.sumberids.includes(srcId);
                        return (
                          <div key={src.id} className="col-12 col-sm-6">
                            <div className="form-check">
                              <input
                                id={`src-${src.id}`}
                                className="form-check-input"
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => handleCheckboxChange(srcId)}
                                disabled={loading}
                              />
                              <label htmlFor={`src-${src.id}`} className="form-check-label text-dark small" style={{ cursor: "pointer", userSelect: "none" }}>
                                {src.nama}
                              </label>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

              </div>

              {/* RIGHT COLUMN: Data Pribadi */}
              <div className="col-12 col-lg-6 pl-lg-4">
                <h5 className="fw-bold text-dark mb-4 pb-2 border-bottom d-flex align-items-center" style={{ fontSize: "15px" }}>
                  <span className="rounded-circle d-inline-flex justify-content-center align-items-center me-2 fw-bold" style={{ width: "22px", height: "22px", fontSize: "11px", backgroundColor: "rgba(200, 40, 64, 0.1)", color: "#C82840" }}>2</span>
                  <span style={{ color: "#8B1A2C" }}>Data Pribadi Calon Mahasiswa</span>
                </h5>

                {/* Nama Lengkap & Jenis Kelamin */}
                <div className="row g-3 mb-3">
                  <div className="col-12 col-sm-8">
                    <label htmlFor="nama" className="form-label fw-bold text-muted small mb-1">NAMA LENGKAP *</label>
                    <div className="input-group">
                      <span className="input-group-text bg-light text-muted"><FaUser /></span>
                      <input
                        id="nama"
                        type="text"
                        name="nama"
                        placeholder="Nama Lengkap Sesuai Ijazah"
                        className="form-control py-2"
                        value={form.nama}
                        onChange={(e) => {
                          handleInputChange(e);
                          e.target.setCustomValidity("");
                        }}
                        onInvalid={(e) => e.target.setCustomValidity("Tidak Boleh Kosong..!!")}
                        disabled={loading}
                        required
                      />
                    </div>
                  </div>
                  <div className="col-12 col-sm-4">
                    <label htmlFor="kelamin" className="form-label fw-bold text-muted small mb-1">GENDER *</label>
                    <select
                      id="kelamin"
                      name="kelamin"
                      className={getSelectClass(form.kelamin)}
                      value={form.kelamin}
                      onChange={(e) => {
                        handleInputChange(e);
                        e.target.setCustomValidity("");
                      }}
                      onInvalid={(e) => e.target.setCustomValidity("Tidak Boleh Kosong..!!")}
                      disabled={loading}
                      required
                    >
                      <option value="">Pilih</option>
                      <option value="P">Laki-Laki</option>
                      <option value="W">Wanita</option>
                    </select>
                  </div>
                </div>

                {/* Tempat Lahir & Tanggal Lahir (Split dropdowns) */}
                <div className="row g-3 mb-3">
                  <div className="col-12 col-sm-4">
                    <label htmlFor="tempatlahir" className="form-label fw-bold text-muted small mb-1">TEMPAT LAHIR *</label>
                    <input
                      id="tempatlahir"
                      type="text"
                      name="tempatlahir"
                      placeholder="Kabupaten/Kota Lahir"
                      className="form-control py-2"
                      value={form.tempatlahir}
                      onChange={(e) => {
                        handleInputChange(e);
                        e.target.setCustomValidity("");
                      }}
                      onInvalid={(e) => e.target.setCustomValidity("Tidak Boleh Kosong..!!")}
                      disabled={loading}
                      required
                    />
                  </div>

                  <div className="col-12 col-sm-8">
                    <label className="form-label fw-bold text-muted small mb-1 d-block">TANGGAL LAHIR *</label>
                    <div className="row g-2">
                      <div className="col-4">
                        <select
                          name="birthDay"
                          className={getSelectClass(form.birthDay)}
                          value={form.birthDay}
                          onChange={(e) => {
                            handleInputChange(e);
                            e.target.setCustomValidity("");
                          }}
                          onInvalid={(e) => e.target.setCustomValidity("Tidak Boleh Kosong..!!")}
                          disabled={loading}
                          required
                        >
                          <option value="">Tanggal</option>
                          {days.map(d => (
                            <option key={d} value={d}>{d}</option>
                          ))}
                        </select>
                      </div>
                      <div className="col-4">
                        <select
                          name="birthMonth"
                          className={getSelectClass(form.birthMonth)}
                          value={form.birthMonth}
                          onChange={(e) => {
                            handleInputChange(e);
                            e.target.setCustomValidity("");
                          }}
                          onInvalid={(e) => e.target.setCustomValidity("Tidak Boleh Kosong..!!")}
                          disabled={loading}
                          required
                        >
                          <option value="">Bulan</option>
                          {months.map(m => (
                            <option key={m.num} value={m.num}>{m.name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="col-4">
                        <select
                          name="birthYear"
                          className={getSelectClass(form.birthYear)}
                          value={form.birthYear}
                          onChange={(e) => {
                            handleInputChange(e);
                            e.target.setCustomValidity("");
                          }}
                          onInvalid={(e) => e.target.setCustomValidity("Tidak Boleh Kosong..!!")}
                          disabled={loading}
                          required
                        >
                          <option value="">Tahun</option>
                          {years.map(y => (
                            <option key={y} value={y}>{y}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Alamat Rumah */}
                <div className="mb-3">
                  <label htmlFor="alamat" className="form-label fw-bold text-muted small mb-1">ALAMAT RUMAH LENGKAP *</label>
                  <div className="input-group">
                    <span className="input-group-text bg-light text-muted"><FaMapMarkerAlt /></span>
                    <input
                      id="alamat"
                      type="text"
                      name="alamat"
                      placeholder="Dusun, RT/RW, Desa/Kelurahan, Kecamatan, Kabupaten"
                      className="form-control py-2"
                      value={form.alamat}
                      onChange={(e) => {
                        handleInputChange(e);
                        e.target.setCustomValidity("");
                      }}
                      onInvalid={(e) => e.target.setCustomValidity("Tidak Boleh Kosong..!!")}
                      disabled={loading}
                      required
                    />
                  </div>
                </div>

                {/* Telepon & Email */}
                <div className="row g-3 mb-3">
                  <div className="col-12 col-sm-6">
                    <label htmlFor="telepon" className="form-label fw-bold text-muted small mb-1">NO TELEPON / WA *</label>
                    <div className="input-group">
                      <span className="input-group-text bg-light text-muted"><FaPhoneAlt /></span>
                      <input
                        id="telepon"
                        type="text"
                        name="telepon"
                        placeholder="Telepon/WA Aktif"
                        className="form-control py-2"
                        value={form.telepon}
                        onChange={(e) => {
                          handleInputChange(e);
                          e.target.setCustomValidity("");
                        }}
                        onInvalid={(e) => e.target.setCustomValidity("Tidak Boleh Kosong..!!")}
                        disabled={loading}
                        required
                      />
                    </div>
                  </div>
                  <div className="col-12 col-sm-6">
                    <label htmlFor="email" className="form-label fw-bold text-muted small mb-1">ALAMAT EMAIL *</label>
                    <div className="input-group">
                      <span className="input-group-text bg-light text-muted"><FaEnvelope /></span>
                      <input
                        id="email"
                        type="email"
                        name="email"
                        placeholder="nama@domain.com"
                        className="form-control py-2"
                        value={form.email}
                        onChange={(e) => {
                          handleInputChange(e);
                          e.target.setCustomValidity("");
                        }}
                        onInvalid={(e) => e.target.setCustomValidity("Tidak Boleh Kosong..!!")}
                        disabled={loading}
                        required
                      />
                    </div>
                  </div>
                </div>

                {/* Asal Sekolah */}
                <div className="mb-4">
                  <label htmlFor="asalsekolah" className="form-label fw-bold text-muted small mb-1">ASAL SEKOLAH (SMA/MA/SMK/PONDOK) *</label>
                  <div className="input-group">
                    <span className="input-group-text bg-light text-muted"><FaSchool /></span>
                    <input
                      id="asalsekolah"
                      type="text"
                      name="asalsekolah"
                      placeholder="Nama Sekolah Asal Anda"
                      maxLength={40}
                      className="form-control py-2"
                      value={form.asalsekolah}
                      onChange={(e) => {
                        handleInputChange(e);
                        e.target.setCustomValidity("");
                      }}
                      onInvalid={(e) => e.target.setCustomValidity("Tidak Boleh Kosong..!!")}
                      disabled={loading}
                      required
                    />
                  </div>
                </div>

                {/* Token ID (Hidden input) */}
                <input
                  type="hidden"
                  name="tokenid"
                  value={form.tokenid}
                />

                {/* Visual Captcha */}
                <div className="row g-3 align-items-center mb-4 p-3 bg-light rounded-3 border">
                  <div className="col-12 col-sm-5 d-flex gap-2 align-items-center justify-content-center">
                    <canvas 
                      ref={captchaCanvasRef} 
                      width="150" 
                      height="44" 
                      className="rounded border shadow-xs"
                      style={{ background: "#eee", cursor: "pointer" }}
                      onClick={generateCaptcha}
                      title="Klik untuk ganti kode baru"
                    />
                    <button 
                      type="button" 
                      onClick={generateCaptcha}
                      className="btn btn-outline-secondary p-2 d-flex align-items-center justify-content-center"
                      style={{ height: "40px", width: "40px" }}
                      title="Ganti kode"
                      disabled={loading}
                    >
                      <FaSyncAlt />
                    </button>
                  </div>
                  <div className="col-12 col-sm-7">
                    <label htmlFor="captchaInput" className="form-label fw-bold text-muted small mb-1">MASUKKAN KODE UNIK DI SAMPING *</label>
                    <input
                      id="captchaInput"
                      type="text"
                      name="captchaInput"
                      placeholder="Ketik Kode Captcha"
                      className="form-control text-uppercase text-center fw-bold py-2"
                      value={form.captchaInput}
                      onChange={(e) => {
                        handleInputChange(e);
                        e.target.setCustomValidity("");
                      }}
                      onInvalid={(e) => e.target.setCustomValidity("Tidak Boleh Kosong..!!")}
                      disabled={loading}
                      required
                    />
                  </div>
                </div>

                {/* Save Button */}
                <div className="d-grid mt-4">
                  <button
                    type="submit"
                    className="btn btn-danger btn-lg fw-bold py-3 text-uppercase border-0 shadow-sm d-flex justify-content-center align-items-center gap-2"
                    style={{ 
                      background: "linear-gradient(135deg, #C82840 0%, #8B1A2C 100%)", 
                      borderRadius: "12px", 
                      boxShadow: "0 6px 20px rgba(200, 40, 64, 0.25)",
                      fontSize: "16px"
                    }}
                    disabled={loading}
                  >
                    {loading ? (
                      <>
                        <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
                        Memproses Pendaftaran...
                      </>
                    ) : (
                      <>
                        Simpan Data Pendaftaran <FaArrowRight />
                      </>
                    )}
                  </button>
                </div>

              </div>

            </div>
          </form>
        </div>
      </div>
      
      {/* Footer */}
      <footer className="mt-auto py-4 text-center text-secondary" style={{ borderTop: "1px solid rgba(0,0,0,0.06)", fontSize: "13px" }}>
        <div className="container">
          <p className="mb-0 fw-semibold text-white-50">PMB Unipdu Jombang</p>
        </div>
      </footer>
    </div>
  );
}
