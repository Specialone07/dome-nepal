const nodemailer = require('nodemailer')
const twilio = require('twilio')

// ================= EMAIL SETUP =================
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
})

// ================= WHATSAPP SETUP =================
let twilioClient = null

if (process.env.TWILIO_SID && process.env.TWILIO_AUTH) {
  twilioClient = twilio(
    process.env.TWILIO_SID,
    process.env.TWILIO_AUTH
  )
}

// ================= SEND EMAIL =================
const sendEmail = async (order) => {
  if (!order.shippingAddress.email || !process.env.EMAIL_USER || !process.env.EMAIL_PASS) return
  const itemsHtml = order.items.map(item => `
    <div style="margin-bottom:10px;">
      <strong>${item.name}</strong><br/>
      Variant: ${item.size} · ${item.color}<br/>
      Rs. ${item.price} × ${item.quantity}
    </div>
  `).join('')

  const html = `
  <div style="font-family: Arial, sans-serif; background:#f5f5f5; padding:20px;">
    <div style="max-width:600px; margin:auto; background:white; border-radius:6px; overflow:hidden;">
      
      <!-- Header -->
      <div style="background:#0a7f2e; color:white; padding:12px 20px; display:flex; justify-content:space-between;">
        <strong>Dome</strong>
        <span>${new Date().toDateString()}</span>
      </div>

      <div style="padding:20px; color:#333;">
        <p>Hello, ${order.shippingAddress.name}</p>

        <p>
          This email is to confirm that we have received your order 
          <strong>#${order.orderNumber}</strong> and is being processed.
        </p>

        <!-- Order Info -->
        <div style="border:1px solid #ddd; padding:15px; border-radius:6px; margin:20px 0;">
          <p><strong>Status:</strong> <span style="color:green;">Received</span></p>
          <p><strong>Order:</strong> #${order.orderNumber}</p>
          <p><strong>Name:</strong> ${order.shippingAddress.name}</p>
          <p><strong>Phone:</strong> ${order.shippingAddress.phone}</p>
          <p><strong>Address:</strong> ${order.shippingAddress.street}</p>
          <p><strong>City:</strong> ${order.shippingAddress.city}, ${order.shippingAddress.district}</p>
          <p><strong>Payment:</strong> ${order.paymentMethod === 'fonepay_qr' ? `FonePay QR — Rs. ${order.totalPrice} (we will verify your transaction shortly)` : `Cash on delivery — please keep Rs. ${order.totalPrice} ready`}</p>
        </div>

        <h3>Ordered Products</h3>
        ${itemsHtml}

        <!-- Pricing -->
        <div style="border:1px solid #ddd; padding:15px; border-radius:6px; margin-top:20px;">
          <p>Sub-total: Rs. ${order.subtotal}</p>
          <p>Delivery: Rs. ${order.shippingPrice}</p>
          <p><strong>Total: <span style="color:green;">Rs. ${order.totalPrice}</span></strong></p>
        </div>

        <p style="margin-top:20px;">
          We are working our best to fulfill your order.
        </p>

        <p>
          Track your order:<br/>
          <a href="${(process.env.FRONTEND_URL || 'http://localhost:5173').split(',')[0].trim()}/orders/${order._id}">
            Click here to track
          </a>
        </p>

        <p>
          Customer Support: ${order.shippingAddress.phone}
        </p>

        <p>Thank you for choosing us ❤️</p>

        <p>Best regards,<br/>Dome</p>
      </div>
    </div>
  </div>
  `

  await transporter.sendMail({
    from: `"Dome Store" <${process.env.EMAIL_USER}>`,
    to: order.shippingAddress.email,
    subject: `Order Confirmation - #${order.orderNumber}`,
    html
  })
}

// ================= SEND WHATSAPP =================
const sendWhatsApp = async (order) => {
  if (!twilioClient) {
    console.log('⚠️ WhatsApp not configured')
    return
  }

  try {
    const phone = order.shippingAddress.phone.replace(/^0/, '977')

    await twilioClient.messages.create({
      from: 'whatsapp:+14155238886',
      to: `whatsapp:+${phone}`,
      body: `🛍️ Order Confirmed!

Order: ${order.orderNumber}
Total: Rs. ${order.totalPrice}

Thank you ${order.shippingAddress.name} ❤️`
    })
  } catch (err) {
    console.error('❌ WhatsApp failed:', err.message)
  }
}


// ================= OWNER ALERTS (new order on the website) =================
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const adminUrl = (order) => `${(process.env.FRONTEND_URL || 'http://localhost:5173').split(',')[0].trim()}/admin/orders/${order._id}`
const paymentLine = (order) => order.paymentMethod === 'fonepay_qr'
  ? `FonePay QR - Rs. ${order.totalPrice} (txn ID ${order.paymentResult?.id || '-'}) - VERIFY in admin before shipping`
  : `Cash on delivery - collect Rs. ${order.totalPrice}`

const ownerText = (order) => {
  const a = order.shippingAddress
  const items = order.items.map(i => `- ${i.name} (${i.size}, ${i.color}) x${i.quantity} = Rs. ${i.price * i.quantity}`).join('\n')
  return `NEW ORDER #${order.orderNumber}

${items}

Total: Rs. ${order.totalPrice} (delivery Rs. ${order.shippingPrice})
Payment: ${paymentLine(order)}

Customer: ${a.name}
Phone: ${a.phone}
Address: ${a.street}, ${a.city}, ${a.district}

Open: ${adminUrl(order)}`
}

const sendOwnerEmail = async (order) => {
  const to = process.env.ADMIN_NOTIFY_EMAIL
  if (!to || !process.env.EMAIL_USER || !process.env.EMAIL_PASS) return
  const a = order.shippingAddress
  const rows = order.items.map(i => `<tr><td style="padding:6px 0">${esc(i.name)}<br/><span style="color:#666">${esc(i.size)} - ${esc(i.color)}</span></td><td style="text-align:right">x${esc(i.quantity)}</td><td style="text-align:right">Rs. ${esc(i.price * i.quantity)}</td></tr>`).join('')
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#222">
    <h2 style="margin:0 0 4px">New order #${esc(order.orderNumber)}</h2>
    <p style="margin:0 0 16px;color:#666">${esc(new Date().toLocaleString('en-GB', { timeZone: 'Asia/Kathmandu' }))} (Nepal time)</p>
    <table style="width:100%;border-collapse:collapse;border-top:1px solid #ddd;border-bottom:1px solid #ddd">${rows}</table>
    <p><strong>Total: Rs. ${esc(order.totalPrice)}</strong> (delivery Rs. ${esc(order.shippingPrice)})</p>
    <p><strong>Payment:</strong> ${esc(paymentLine(order))}</p>
    <p><strong>${esc(a.name)}</strong><br/>Phone: <a href="tel:${esc(a.phone)}">${esc(a.phone)}</a><br/>${esc(a.street)}, ${esc(a.city)}, ${esc(a.district)}</p>
    <p><a href="${esc(adminUrl(order))}" style="background:#111;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">Open order in admin</a></p></div>`
  await transporter.sendMail({
    from: `"Dome Store" <${process.env.EMAIL_USER}>`,
    to,
    subject: `New order #${order.orderNumber} - Rs. ${order.totalPrice}`,
    text: ownerText(order),
    html
  })
}

// WhatsApp alert to the owner.
// Preferred: Meta's official WhatsApp Cloud API with an approved "utility" template (see docs/ORDER-ALERTS.md).
// Fallback: CallMeBot, if only CALLMEBOT_APIKEY is set.
const ownerWhatsAppNumber = () => {
  const digits = String(process.env.ADMIN_NOTIFY_WHATSAPP || '').replace(/\D/g, '')
  return digits.length === 10 ? `977${digits}` : digits
}
// Template parameters may not contain new lines, tabs or more than 4 spaces in a row
const waParam = (v, max = 300) => {
  const t = String(v ?? '').replace(/[\r\n\t]+/g, ' | ').replace(/ {2,}/g, ' ').trim() || '-'
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

const sendOwnerWhatsAppCloud = async (order, to) => {
  const a = order.shippingAddress
  const items = order.items.map(i => `${i.name} (${i.size}, ${i.color}) x${i.quantity}`).join(', ')
  const version = process.env.WHATSAPP_API_VERSION || 'v23.0'
  const res = await fetch(`https://graph.facebook.com/${version}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: {
        name: process.env.WHATSAPP_TEMPLATE || 'new_order_alert',
        language: { code: process.env.WHATSAPP_TEMPLATE_LANG || 'en' },
        components: [{
          type: 'body',
          parameters: [
            `#${order.orderNumber}`,
            items,
            paymentLine(order),
            `${a.name}, ${a.phone}`,
            `${a.street}, ${a.city}, ${a.district}`
          ].map(text => ({ type: 'text', text: waParam(text) }))
        }]
      }
    }),
    signal: AbortSignal.timeout(15000)
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(`WhatsApp Cloud API ${res.status}: ${body?.error?.message || 'unknown error'}`)
  }
}

const sendOwnerWhatsApp = async (order) => {
  const to = ownerWhatsAppNumber()
  if (!to) return
  if (process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID) return sendOwnerWhatsAppCloud(order, to)
  const apikey = process.env.CALLMEBOT_APIKEY
  if (!apikey) return
  const url = `https://api.callmebot.com/whatsapp.php?phone=${to}&apikey=${encodeURIComponent(apikey)}&text=${encodeURIComponent(ownerText(order))}`
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) })
  if (!res.ok) throw new Error(`CallMeBot responded ${res.status}`)
}

// ================= MAIN FUNCTION =================
const sendOrderNotifications = async (order) => {
  const jobs = [
    ['owner email', sendOwnerEmail], ['owner WhatsApp', sendOwnerWhatsApp],
    ['customer email', sendEmail], ['customer WhatsApp', sendWhatsApp]
  ]
  const results = await Promise.allSettled(jobs.map(([, fn]) => fn(order)))
  results.forEach((r, i) => { if (r.status === 'rejected') console.error(`Notification failed (${jobs[i][0]}):`, r.reason?.message || r.reason) })
  console.log('Notifications processed for order', order.orderNumber)
}

module.exports = { sendOrderNotifications, ownerText }
