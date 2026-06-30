import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { LOGIN, REGISTER, LANDING } from "@/constants/testIds";
import { GoogleLogo, Lightning, ShieldCheck, Cpu } from "@phosphor-icons/react";
import { toast } from "sonner";
import JhenLogo from "@/components/JhenLogo";

export default function Login() {
  const navigate = useNavigate();
  const { loginWithCredentials, register } = useAuth();
  const [mode, setMode] = useState("login"); // login | register
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
  const handleGoogle = () => {
    const redirectUrl = window.location.origin + "/auth/callback";
    window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "login") {
        await loginWithCredentials(email, password);
      } else {
        await register(name, email, password);
      }
      navigate("/app", { replace: true });
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Authentication failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid={LANDING.root} className="min-h-screen w-full bg-[#0A0A0A] text-white flex">
      {/* Left: brand panel with imagery */}
      <div
        className="hidden lg:flex w-[52%] relative items-end p-12"
        style={{
          backgroundImage:
            "linear-gradient(180deg, rgba(10,10,10,0.6) 0%, rgba(10,10,10,0.95) 100%), url('https://images.pexels.com/photos/26765065/pexels-photo-26765065.png?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940')",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <div className="max-w-md">
          <div className="flex items-center gap-2 mb-6">
            <JhenLogo sizeClass="h-20" />
          </div>
          <h1
            className="text-4xl sm:text-5xl lg:text-6xl font-extrabold leading-[1.05] tracking-tight"
            style={{ fontFamily: "Manrope, sans-serif" }}
          >
            Just-in-Time<br />
            <span className="text-emerald-400">Hybrid Execution</span><br />
            Network.
          </h1>
          <p className="mt-6 text-neutral-400 text-base max-w-sm">
            Run small models locally on WebGPU. Escalate heavy prompts to Gemini.
            Slash cloud cost to <span className="text-emerald-400 font-mono">$0</span> for everything light.
          </p>
          <div className="mt-10 grid grid-cols-3 gap-4 text-xs">
            <Feature icon={Cpu} label="Local Edge" sub="WebGPU / WASM" />
            <Feature icon={Lightning} label="Smart Router" sub="Tokens + Regex" />
            <Feature icon={ShieldCheck} label="Privacy-first" sub="No data leaves" />
          </div>
        </div>
      </div>

      {/* Right: auth panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <JhenLogo sizeClass="h-16" />
          </div>
          <h2 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "Manrope, sans-serif" }}>
            {mode === "login" ? "Welcome back" : "Create your account"}
          </h2>
          <p className="mt-1 text-sm text-neutral-400">
            {mode === "login"
              ? "Sign in to continue routing prompts between edge and cloud."
              : "Start running models in your browser within seconds."}
          </p>

          <button
            data-testid={LANDING.googleLoginButton}
            onClick={handleGoogle}
            className="mt-6 w-full flex items-center justify-center gap-3 py-3 rounded-md bg-white/5 border border-white/10 hover:bg-white/10 transition-colors text-sm font-medium"
          >
            <GoogleLogo size={18} weight="bold" />
            Continue with Google
          </button>

          <div className="flex items-center gap-3 my-6 text-xs text-neutral-500">
            <div className="flex-1 h-px bg-white/10" />
            <span>or</span>
            <div className="flex-1 h-px bg-white/10" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === "register" && (
              <input
                data-testid={REGISTER.nameInput}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full name"
                required
                className="w-full px-4 py-3 rounded-md bg-[#0A0A0A] border border-white/10 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none text-sm text-white placeholder:text-neutral-500"
              />
            )}
            <input
              data-testid={mode === "login" ? LOGIN.emailInput : REGISTER.emailInput}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@domain.com"
              required
              className="w-full px-4 py-3 rounded-md bg-[#0A0A0A] border border-white/10 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none text-sm text-white placeholder:text-neutral-500"
            />
            <input
              data-testid={mode === "login" ? LOGIN.passwordInput : REGISTER.passwordInput}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              required
              minLength={6}
              className="w-full px-4 py-3 rounded-md bg-[#0A0A0A] border border-white/10 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none text-sm text-white placeholder:text-neutral-500"
            />
            <button
              data-testid={mode === "login" ? LOGIN.submitButton : REGISTER.submitButton}
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-md bg-emerald-500 text-black font-semibold text-sm hover:bg-emerald-400 transition-colors disabled:opacity-60"
            >
              {busy ? "Working…" : mode === "login" ? "Sign in" : "Create account"}
            </button>
          </form>

          <p className="mt-6 text-xs text-neutral-500 text-center">
            {mode === "login" ? (
              <>
                New to JHEN?{" "}
                <button
                  data-testid={LOGIN.registerLink}
                  onClick={() => setMode("register")}
                  className="text-emerald-400 hover:text-emerald-300"
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <button
                  data-testid={REGISTER.loginLink}
                  onClick={() => setMode("login")}
                  className="text-emerald-400 hover:text-emerald-300"
                >
                  Sign in
                </button>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}

function Feature({ icon: Icon, label, sub }) {
  return (
    <div className="border border-white/10 rounded-md p-3 bg-black/40 backdrop-blur-sm">
      <Icon size={16} weight="duotone" className="text-emerald-400" />
      <div className="mt-2 text-white text-xs font-semibold" style={{ fontFamily: "Manrope, sans-serif" }}>
        {label}
      </div>
      <div className="text-[10px] text-neutral-500 font-mono uppercase tracking-wider">{sub}</div>
    </div>
  );
}
