const { onRequest } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");

admin.initializeApp();
const db = admin.firestore();

exports.midtransCallback = onRequest(async (req, res) => {
  // Hanya menerima request POST dari Midtrans
  if (req.method !== "POST") {
    return res.status(405).send("Method Not Allowed");
  }

  const callbackData = req.body;
  if (!callbackData) {
    return res.status(400).send("Bad Request");
  }

  const order_id = callbackData.order_id;
  const transaction_id = callbackData.transaction_id;
  const payment_type = callbackData.payment_type || "unknown";
  const transaction_time = callbackData.transaction_time || new Date().toISOString();
  const transaction_status = callbackData.transaction_status;
  const statusCode = Number(callbackData.status_code);

  const prefix = String(order_id || "").substring(0, 3);
  const today = new Date().toISOString().split("T")[0]; // format YYYY-MM-DD

  try {
    // A. JIKA STATUS PENDING (201)
    if (statusCode === 201 && transaction_status === "pending") {
      if (prefix === "REG") {
        // Cari pendaftar berdasarkan referenceid
        const pmbQuery = await db.collection("pmb").where("referenceid", "==", order_id).get();
        let docId = "";
        if (!pmbQuery.empty) {
          docId = pmbQuery.docs[0].id;
        } else {
          // fallback cari berdasarkan PMBID
          const possiblePmbId = order_id.substring(3, order_id.length - 2);
          const docSnap = await db.collection("pmb").doc(possiblePmbId).get();
          if (docSnap.exists) {
            docId = docSnap.id;
          }
        }

        if (docId) {
          await db.collection("pmb").doc(docId).update({
            trxid: transaction_id,
            tanggaledit: today,
            waktusnaptoken: transaction_time,
            payment_type: payment_type,
            transaction_status: transaction_status
          });
        }
      } else if (prefix === "TKN") {
        const tokenRef = db.collection("token").doc(order_id);
        const tokenSnap = await tokenRef.get();
        if (tokenSnap.exists) {
          await tokenRef.update({
            trxid: transaction_id,
            tanggalbuat: today
          });
        }
      }
    }

    // B. JIKA STATUS SETTLEMENT / LUNAS (200)
    else if ((statusCode === 200 || statusCode === 201) && transaction_status === "settlement") {
      if (prefix === "REG") {
        let querySnap = await db.collection("pmb").where("referenceid", "==", order_id).get();
        if (querySnap.empty) {
          querySnap = await db.collection("pmb").where("trxid", "==", transaction_id).get();
        }

        let docId = "";
        let studentData = null;
        if (!querySnap.empty) {
          docId = querySnap.docs[0].id;
          studentData = querySnap.docs[0].data();
        } else {
          const possiblePmbId = order_id.substring(3, order_id.length - 2);
          const docSnap = await db.collection("pmb").doc(possiblePmbId).get();
          if (docSnap.exists) {
            docId = docSnap.id;
            studentData = docSnap.data();
          }
        }

        if (docId && studentData) {
          // Cegah duplikasi pencatatan log jika sudah lunas
          if (studentData.sudahbayar !== "Y") {
            // 1. Update PMB lunas
            await db.collection("pmb").doc(docId).update({
              sudahbayar: "Y",
              tanggaledit: today,
              transaction_status: "settlement"
            });

            const PMBID = studentData.pmbid || docId;
            const TokenID = studentData.tokenid || "";
            const BiayaDaftar = Number(studentData.biayadaftar || 0);
            const Terhitung = BiayaDaftar * 0.1;

            // 2. Log ke collection 'bayar'
            const newBayarId = "BYR_" + Date.now() + "_" + Math.random().toString(36).substring(2, 9).toUpperCase();
            await db.collection("bayar").doc(newBayarId).set({
              bayarid: newBayarId,
              pmbid: PMBID,
              tokenid: TokenID,
              tanggalbayar: today,
              jumlah: BiayaDaftar,
              loginbuat: PMBID,
              tanggalbuat: today,
              jenisbayar: "D",
              keterangan: "Bayar"
            });

            // 3. Log ke collection 'bayar_afiliasi'
            if (TokenID) {
              const newBayarAffId = "BYR" + Date.now() + "_" + Math.random().toString(36).substring(2, 9).toUpperCase();
              await db.collection("bayar_afiliasi").doc(newBayarAffId).set({
                bayarafiliasiid: newBayarAffId,
                pmbid: PMBID,
                tokenid: TokenID,
                jumlahsaldo: Terhitung,
                loginbuat: PMBID,
                tanggalbuat: today,
                jenisbayar: "S",
                keterangan: "Bayar"
              });
            }
          }
        }
      } else if (prefix === "TKN") {
        const tokenRef = db.collection("token").doc(order_id);
        const tokenSnap = await tokenRef.get();
        if (tokenSnap.exists) {
          const tknData = tokenSnap.data();
          if (tknData.status !== "N") {
            await tokenRef.update({
              status: "N",
              tanggalbuat: today
            });
          }
        }
      }
    }

    // C. JIKA STATUS GAGAL / BATAL / EXPIRED
    else if (["deny", "cancel", "expire"].includes(transaction_status)) {
      if (prefix === "REG") {
        const pmbQuery = await db.collection("pmb").where("referenceid", "==", order_id).get();
        if (!pmbQuery.empty) {
          const docId = pmbQuery.docs[0].id;
          await db.collection("pmb").doc(docId).update({
            transaction_status: transaction_status,
            sudahbayar: "N",
            tanggaledit: today
          });
        }
      } else if (prefix === "TKN") {
        const tokenRef = db.collection("token").doc(order_id);
        const tokenSnap = await tokenRef.get();
        if (tokenSnap.exists) {
          await tokenRef.update({
            trxid: 0,
            status: "Y"
          });
        }
      }
    }

    return res.status(200).json({ status: "success" });
  } catch (error) {
    console.error("Callback Error:", error);
    return res.status(500).send("Internal Server Error");
  }
});
