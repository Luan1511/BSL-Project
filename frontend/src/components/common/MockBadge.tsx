// Marks pages whose figures are simulated rather than read from the backend
export default function MockBadge() {
  return (
    <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-600 border border-amber-500/30">
      Dữ liệu mô phỏng
    </span>
  );
}
