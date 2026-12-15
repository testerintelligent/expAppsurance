import React, { useEffect } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import Navbar from "../component/navbar/navbar";
import Sidebar from "./sidebar";

const DashboardLayout = () => {
  const navigate = useNavigate();

  // Alt + Shift + T opens the Batch Process screen
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && e.code === "KeyT") {
        e.preventDefault();
        navigate("/batches");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigate]);

  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh", background: "#eef1f4" }}>
      <Navbar />

      <div style={{ display: "flex", flex: 1, minHeight: 0 }}>
        <Sidebar />

        <main style={{ flex: 1, overflow: "auto", background: "#eff3f6" }}>
          <div className="policy-screen-shell">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;
