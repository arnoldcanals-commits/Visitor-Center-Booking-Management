export default function PaymentMethodSelector({
  value,
  onChange,
  options = [],
  error = "",
}) {
  return (
    <div className="mt-4">
      {error && (
        <p role="alert" className="mb-3 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      {options.length === 0 ? (
        <p className="text-sm text-gray-600 dark:text-slate-300">
          No payment methods are currently available.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {options.map((method) => (
            <label
              key={method.id}
              className="flex items-center gap-2 p-3 border rounded-lg cursor-pointer hover:bg-gray-50 text-gray-900 dark:text-white dark:hover:bg-slate-700"
            >
              <input
                type="radio"
                name="payment"
                value={method.name}
                checked={value === method.name}
                onChange={() => onChange(method.name)}
              />
              <span>{method.name}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
