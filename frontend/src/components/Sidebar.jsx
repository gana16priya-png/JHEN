import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { APP, LOGOUT } from "@/constants/testIds";
import { Lightning, ChartLine, SignOut } from "@phosphor-icons/react";
import ConversationList from "@/components/ConversationList";
import JhenLogo from "@/components/JhenLogo";

const NavItem = ({ to, icon: Icon, label, testid, end }) => (
  <NavLink
    to={to}
    end={end}
    data-testid={testid}
    className={({ isActive }) =>
      `group flex items-center gap-3 px-3 py-2 rounded-md transition-colors duration-200 ${
        isActive ? "bg-white/5 text-white" : "text-neutral-400 hover:bg-white/5 hover:text-white"
      }`
    }
  >
    <Icon size={18} weight="duotone" />
    <span className="text-sm">{label}</span>
  </NavLink>
);

export default function Sidebar({ conversations, activeConvId, onSelectConv, onConvChange, onNewConversation }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <aside
      data-testid={APP.sidebar}
      className="w-[260px] shrink-0 h-screen sticky top-0 border-r border-white/10 bg-[#0A0A0A] flex flex-col"
    >
      <div className="px-5 py-5 flex items-center justify-center border-b border-white/10">
        <JhenLogo sizeClass="h-24" />
      </div>

      <nav className="p-2 space-y-1 border-b border-white/10">
        <NavItem to="/app" end icon={Lightning} label="Workspace" testid={APP.navWorkspace} />
        <NavItem to="/app/analytics" icon={ChartLine} label="Analytics" testid={APP.navAnalytics} />
      </nav>

      <ConversationList
        items={conversations || []}
        activeId={activeConvId}
        onSelect={onSelectConv}
        onChange={onConvChange}
        onNew={onNewConversation}
      />

      <div className="p-3 border-t border-white/10">
        <div data-testid={APP.userBadge} className="flex items-center gap-3 px-2 py-2 rounded-md">
          {user?.picture ? (
            <img src={user.picture} alt="" className="h-8 w-8 rounded-full" />
          ) : (
            <div className="h-8 w-8 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-sm font-bold">
              {(user?.name || "?").charAt(0).toUpperCase()}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="text-xs text-white truncate">{user?.name}</div>
            <div className="text-[10px] text-neutral-500 truncate font-mono">{user?.email}</div>
          </div>
          <button
            data-testid={LOGOUT.button}
            onClick={handleLogout}
            title="Sign out"
            className="p-1.5 rounded-md text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <SignOut size={16} weight="bold" />
          </button>
        </div>
      </div>
    </aside>
  );
}
