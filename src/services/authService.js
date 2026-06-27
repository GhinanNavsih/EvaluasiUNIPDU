import { collection, query, where, getDocs } from "firebase/firestore";
import { db } from "../firebase/config";
import { hashPassword, verifyPassword } from "../utils/hash";

export const loginAdmin = async (username, password) => {
  const q = query(
    collection(db, "users"),
    where("username", "==", username)
  );

  const snapshot = await getDocs(q);

  if (snapshot.empty) {
    throw new Error("Username tidak ditemukan");
  }

  const userDoc = snapshot.docs[0];
  const user = userDoc.data();

  if (!verifyPassword(password, user.password)) {
    throw new Error("Password salah");
  }

  if (user.na !== "N") {
    throw new Error("User tidak aktif");
  }

  return {
    id: userDoc.id,
    ...user,
  };
};

export const loginStudent = async (pmbid, password) => {
  let q = query(
    collection(db, "students"),
    where("pmbid", "==", pmbid)
  );

  let snapshot = await getDocs(q);

  if (snapshot.empty) {
    q = query(
      collection(db, "students"),
      where("username", "==", pmbid)
    );
    snapshot = await getDocs(q);
  }

  if (snapshot.empty) {
    throw new Error("PMBID atau Username tidak ditemukan");
  }

  const studentDoc = snapshot.docs[0];
  const student = studentDoc.data();

  if (!verifyPassword(password, student.passwordHash)) {
    throw new Error("Password salah");
  }

  if (student.aktif === false) {
    throw new Error("Akun pendaftaran Anda tidak aktif");
  }

  return {
    id: studentDoc.id,
    ...student,
  };
};