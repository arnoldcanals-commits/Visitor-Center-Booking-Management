export default function PaymentMethodSelector({
  value,
  onChange,
  options = [],
  error = "",
}) {
  const selectedMethod = options.find((method) => method.name === value);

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

      {selectedMethod?.qr_code && (
        <div className="mt-4 flex flex-col items-center rounded-lg border border-gray-200 dark:border-slate-600 p-4">
          <p className="mb-3 text-sm font-medium text-gray-800 dark:text-slate-100">
            Scan to pay with {selectedMethod.name}
          </p>
          <img
            src={selectedMethod.qr_code}
            alt={`${selectedMethod.name} payment QR code`}
            className="max-h-64 max-w-full rounded-md object-contain"
          />
        </div>
      )}
      {selectedMethod && !selectedMethod.qr_code && (
        <p className="mt-4 text-sm text-gray-600 dark:text-slate-300">
          Pay in person. No QR code is required for {selectedMethod.name}.
        </p>
      )}
    </div>
  );
}
