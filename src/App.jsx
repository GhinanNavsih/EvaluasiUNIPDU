import { Routes, Route } from "react-router-dom";

import Home from "./pages/public/Home";
import Login from "./pages/auth/Login";
import LoginAdmin from "./pages/auth/LoginAdmin";
import Register from "./pages/auth/Register";
import AdminLayout from "./components/AdminLayout";
import StudentLayout from "./layouts/StudentLayout";
import Afiliasi from "./pages/public/Afiliasi";

function App() {
  return (
    <Routes>
      <Route path="/" element={<Login />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/afiliasi" element={<Afiliasi />} />

      <Route
        path="/login-admin"
        element={<LoginAdmin />}
      />

      <Route path="/admin" element={<AdminLayout />} />
      <Route path="/admin/:mdl" element={<AdminLayout />} />

      <Route path="/student" element={<StudentLayout />} />
      <Route path="/student/:mdl" element={<StudentLayout />} />
    </Routes>
  );
}

export default App;