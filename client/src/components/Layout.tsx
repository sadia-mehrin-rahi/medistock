import { NavLink, Outlet } from "react-router-dom";
import { loggedOut, useAppDispatch, useAppSelector } from "../store";

export default function Layout() {
  const user = useAppSelector((s) => s.auth.user);
  const dispatch = useAppDispatch();

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">MediStock</div>
        <nav>
          <NavLink to="/" end>Dashboard</NavLink>
          <NavLink to="/medicines">Medicines</NavLink>
          <NavLink to="/movements">Stock history</NavLink>
          <NavLink to="/reports">Reports</NavLink>
        </nav>
        <div className="user-box">
          <div>{user?.name}</div>
          <small>{user?.role}</small>
          <button className="link" onClick={() => dispatch(loggedOut())}>Log out</button>
        </div>
      </aside>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
