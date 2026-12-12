import React from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';

export const StaffLoginPortal = ({
  staffLoginError,
  setStaffLoginError,
  staffLoginLoading,
  setStaffLoginLoading,
  staffLoginCredentials,
  setStaffLoginCredentials,
  loginUser,
  isEmployeeUser,
  setIsAuthenticated,
  setAuthView,
  getFirstAccessibleTab,
  setActiveTab,
}) => {
  return (
    <div className="min-h-screen bg-gradient-to-br from-white via-[#FAF5FF] to-white flex items-center justify-center p-4 font-sans antialiased relative">
      <button
        type="button"
        onClick={() => {
          setAuthView('landing');
          if (typeof window !== 'undefined' && window.history && window.history.pushState) {
            window.history.pushState({}, '', '/');
          }
        }}
        className="absolute top-6 left-6 px-4 py-2 rounded-xl bg-white/95 hover:bg-white border border-purple-200 text-purple-900 hover:text-[#D81B60] text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
      >
        <span>← Back to Website</span>
      </button>

      <div className="bg-white/95 backdrop-blur-md p-8 rounded-3xl border border-purple-100 shadow-2xl w-full max-w-md animate-fade-in text-center">
        <div className="flex justify-center mb-3">
          <img
            src="/Logo.png"
            alt="Salbeau"
            className="h-14 w-auto object-contain select-none"
          />
        </div>
        <div className="inline-block px-3 py-1 rounded-full bg-purple-50 text-purple-700 text-[10px] font-black uppercase tracking-wider mb-2 border border-purple-200">
          Staff & Operations Portal
        </div>
        <p className="text-xs font-bold text-gray-500 mb-6">
          Authorized Store Personnel, Packing Team & Delivery Riders
        </p>

        {staffLoginError && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold text-left flex items-start gap-2">
            <AlertCircle size={15} className="text-rose-600 shrink-0 mt-0.5" />
            <span>{staffLoginError}</span>
          </div>
        )}

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setStaffLoginLoading(true);
            setStaffLoginError(null);
            try {
              const trimmedId = (staffLoginCredentials.identifier || '').trim();
              const res = await loginUser(trimmedId, staffLoginCredentials.password, 'staff');
              if (res?.success) {
                const loggedInIsEmployee = isEmployeeUser(res.user);
                if (!loggedInIsEmployee) {
                  setStaffLoginError('Administrator credentials cannot be used on the Staff Portal. Please sign in at /admin.');
                  return;
                }
                setIsAuthenticated(true);
                setAuthView('staff');
                const targetTab = getFirstAccessibleTab(res.user);
                setActiveTab(targetTab);
                if (typeof window !== 'undefined' && window.history && window.history.replaceState) {
                  window.history.replaceState({ tab: targetTab }, '', `/employee/${targetTab}`);
                }
              }
            } catch (err) {
              setStaffLoginError(err.message || 'Staff login failed. Please verify credentials or contact administrator.');
            } finally {
              setStaffLoginLoading(false);
            }
          }}
          className="space-y-4 text-left text-xs"
        >
          <div>
            <label className="block text-gray-800 font-bold mb-1.5">Employee ID, Staff Email or Phone</label>
            <input
              type="text"
              required
              placeholder="e.g. EMP001, staff@salbeau.com, or mobile"
              value={staffLoginCredentials.identifier}
              onChange={(e) => setStaffLoginCredentials({ ...staffLoginCredentials, identifier: e.target.value })}
              className="w-full p-3 rounded-xl border border-purple-100 outline-none focus:border-purple-600 bg-white font-medium shadow-2xs text-gray-900 text-xs"
            />
          </div>

          <div>
            <label className="block text-gray-800 font-bold mb-1.5">Password / Security PIN</label>
            <input
              type="password"
              required
              placeholder="••••••••"
              value={staffLoginCredentials.password}
              onChange={(e) => setStaffLoginCredentials({ ...staffLoginCredentials, password: e.target.value })}
              className="w-full p-3 rounded-xl border border-purple-100 outline-none focus:border-purple-600 bg-white font-medium shadow-2xs text-gray-900 text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={staffLoginLoading}
            className="w-full bg-gradient-to-r from-purple-700 to-indigo-700 hover:from-purple-800 hover:to-purple-900 text-white py-3.5 rounded-xl font-bold text-xs shadow-md transition-all active:scale-[0.99] cursor-pointer mt-2 flex items-center justify-center gap-2 disabled:opacity-70"
          >
            {staffLoginLoading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                <span>Verifying Staff Credentials...</span>
              </>
            ) : (
              <span>Sign In to Staff Console</span>
            )}
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-purple-100 text-[11px] text-gray-400 font-medium">
          Internal Operations Console • Salbeau Beauty Ltd.
        </div>
      </div>
    </div>
  );
};

export const AdminLoginPortal = ({
  loginError,
  setLoginError,
  loginLoading,
  setLoginLoading,
  loginCredentials,
  setLoginCredentials,
  loginUser,
  isEmployeeUser,
  setIsAuthenticated,
  setAuthView,
  getFirstAccessibleTab,
  setActiveTab,
}) => {
  return (
    <div className="min-h-screen bg-gradient-to-br from-white via-[#F8FAFC] to-white flex items-center justify-center p-4 font-sans antialiased relative">
      <button
        type="button"
        onClick={() => {
          setAuthView('landing');
          if (typeof window !== 'undefined' && window.history && window.history.pushState) {
            window.history.pushState({}, '', '/');
          }
        }}
        className="absolute top-6 left-6 px-4 py-2 rounded-xl bg-white/95 hover:bg-white border border-pink-200 text-gray-700 hover:text-[#D81B60] text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
      >
        <span>← Back to Website</span>
      </button>

      <div className="bg-white/90 backdrop-blur-md p-8 rounded-3xl border border-pink-100 shadow-2xl w-full max-w-md animate-fade-in text-center">
        <div className="flex justify-center mb-3">
          <img
            src="/Logo.png"
            alt="Salbeau"
            className="h-14 w-auto object-contain select-none"
          />
        </div>
        <p className="text-xs font-extrabold text-gray-800 uppercase tracking-wider mb-6">
          Admin Executive Portal
        </p>

        {loginError && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold text-left flex items-start gap-2">
            <AlertCircle size={15} className="text-rose-600 shrink-0 mt-0.5" />
            <span>{loginError}</span>
          </div>
        )}

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setLoginLoading(true);
            setLoginError(null);
            try {
              const res = await loginUser(loginCredentials.email, loginCredentials.password, 'admin');
              if (res?.success) {
                const loggedInIsEmployee = isEmployeeUser(res.user);
                if (loggedInIsEmployee) {
                  setLoginError('Staff credentials cannot be used on the Admin Portal. Please sign in at /staff.');
                  return;
                }
                setIsAuthenticated(true);
                setAuthView('admin');
                const targetTab = getFirstAccessibleTab(res.user);
                setActiveTab(targetTab);
                if (typeof window !== 'undefined' && window.history && window.history.replaceState) {
                  window.history.replaceState({ tab: targetTab }, '', `/admin/${targetTab}`);
                }
              }
            } catch (err) {
              setLoginError(err.message || 'Login failed. Please check credentials or contact administrator.');
            } finally {
              setLoginLoading(false);
            }
          }}
          className="space-y-4 text-left text-xs"
        >
          <div>
            <label className="block text-gray-800 font-bold mb-1.5">Login Email</label>
            <input
              type="email"
              required
              placeholder="admin@salbeau.com"
              value={loginCredentials.email}
              onChange={(e) => setLoginCredentials({ ...loginCredentials, email: e.target.value })}
              className="w-full p-3 rounded-xl border border-pink-100/90 outline-none focus:border-[#D81B60] bg-white font-medium shadow-2xs text-gray-900 text-xs"
            />
          </div>

          <div>
            <label className="block text-gray-800 font-bold mb-1.5">Password</label>
            <input
              type="password"
              required
              value={loginCredentials.password}
              onChange={(e) => setLoginCredentials({ ...loginCredentials, password: e.target.value })}
              className="w-full p-3 rounded-xl border border-pink-100/90 outline-none focus:border-[#D81B60] bg-white font-medium shadow-2xs text-gray-900 text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={loginLoading}
            className="w-full bg-gradient-to-r from-[#D81B60] to-[#E25586] hover:from-[#b83760] hover:to-[#D81B60] text-white py-3.5 rounded-xl font-bold text-xs shadow-md transition-all active:scale-[0.99] cursor-pointer mt-2 flex items-center justify-center gap-2 disabled:opacity-70"
          >
            {loginLoading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                <span>Verifying Account...</span>
              </>
            ) : (
              <span>Sign In to Console</span>
            )}
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-pink-100/60 text-[11px] text-gray-400 font-medium">
          Protected Store Operations • Salbeau Beauty Ltd.
        </div>
      </div>
    </div>
  );
};
