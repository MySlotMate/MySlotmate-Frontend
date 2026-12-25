/** Loads Razorpay's checkout script once. */
export function loadRazorpay() {
  return new Promise<void>((resolve, reject) => {
    if (typeof window !== "undefined" && "Razorpay" in window) return resolve();
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Couldn't load the payment window."));
    document.body.appendChild(s);
  });
}
