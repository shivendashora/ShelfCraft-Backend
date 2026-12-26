const router = require("express").Router();
const { prisma } = require("../../lib/prisma");
const { isAuthenticated } = require("../../middlewares/commonMiddleWare");


const PLATFORM_FEE_PERCENT = process.env.PLATFORM_FEE_PERCENT

// order must include book.author (the user who listed the book)
async function paySeller(order) {

    const seller = order.book.author;
    // payoutStatus stays NOT_SENT, so verifying again after the seller adds a UPI ID pays them
    if (!seller.upiId) throw new Error(`Seller ${seller.id} has not added a UPI ID`);

    const amount = Number(order.amount);
    const sellerAmount = Number((amount * (100 - PLATFORM_FEE_PERCENT) / 100).toFixed(2));

    const response = await fetch("https://sandbox.cashfree.com/payout/transfers", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-api-version": "2024-01-01",
            "x-client-id": process.env.CASHFREE_PAYOUT_CLIENT_ID,
            "x-client-secret": process.env.CASHFREE_PAYOUT_CLIENT_SECRET
        },
        body: JSON.stringify({
            transfer_id: `${order.cashFreeOrderId}_${order.id}`,
            transfer_amount: sellerAmount,
            transfer_mode: "upi",
            beneficiary_details: {
                // Cashfree only accepts letters and spaces here
                beneficiary_name: seller.name.replace(/[^a-zA-Z ]+/g, " ").trim() || "Seller",
                beneficiary_instrument_details: { vpa: seller.upiId }
            }
        })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.message);

    await prisma.orders.update({
        where: { id: order.id },
        data: { sellerAmount, payoutStatus: data.status }
    });
}

// Marks one order PAID and takes its copies out of stock, exactly once:
// only the request that moves it out of PENDING touches the stock.
async function markPaid(order) {
    await prisma.$transaction(async (tx) => {
        const claimed = await tx.orders.updateMany({
            where: { id: order.id, status: "PENDING" },
            data: { status: "PAID" }
        });
        if (claimed.count === 0) return;

        const reduced = await tx.book.updateMany({
            where: { id: order.bookId, stock: { gte: order.quantity } },
            data: { stock: { decrement: order.quantity } }
        });

        // someone else bought the last copies while this buyer was paying
        if (reduced.count === 0) {
            console.log(`Order ${order.id} was paid but is out of stock, refund needed`);
            await tx.orders.update({
                where: { id: order.id },
                data: { status: "REFUND_REQUIRED" }
            });
        }
    });
}

router.post('/createOrder', isAuthenticated, async (req, res) => {

    const { productCart, phone } = req.body;
    const userId = req.user.id;
    const cashFreeOrderId = "order_" + Date.now() + "_" + userId;
    let totalPrice = 0;
    const orders = [];

    try {
        for (const product of productCart) {
            const book = await prisma.book.findUnique({
                where: { id: product.bookId }
            });

            if (!book) throw new Error("Product does not exist");
            if (!Number.isInteger(product.quantity) || product.quantity < 1) {
                throw new Error("Invalid quantity");
            }
            if (book.stock < product.quantity) {
                return res.status(409).json({ message: `Only ${book.stock} left of "${book.title}"` });
            }

            const amount = book.price * product.quantity;
            totalPrice += amount;

            orders.push({
                bookId: book.id,
                userId: userId,
                quantity: product.quantity,
                amount: amount,
                cashFreeOrderId: cashFreeOrderId,
                status: "PENDING"
            });
        }
        await prisma.orders.createMany({ data: orders });

        const cashFreeRes = await fetch("https://sandbox.cashfree.com/pg/orders", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-api-version": "2026-01-01",
                "x-client-id": process.env.CASHFREE_APP_ID,
                "x-client-secret": process.env.CASHFREE_SECRET_KEY
            },
            body: JSON.stringify({
                order_id: cashFreeOrderId,
                order_amount: Number(totalPrice.toFixed(2)),
                order_currency: "INR",
                customer_details: {
                    customer_id: "user_" + userId,
                    customer_phone: phone
                }
            })
        });

        const cashFreeOrder = await cashFreeRes.json();
        if (!cashFreeRes.ok) throw new Error(cashFreeOrder.message);

        await prisma.orders.updateMany({
            where: { cashFreeOrderId: cashFreeOrderId },
            data: {
                cf_order_id: String(cashFreeOrder.cf_order_id),
                payment_session_id: cashFreeOrder.payment_session_id,
                expires_at: new Date(cashFreeOrder.order_expiry_time)
            }
        });

        return res.status(201).json({
            message: "Order created",
            order_id: cashFreeOrderId,
            payment_session_id: cashFreeOrder.payment_session_id,
            total_price: totalPrice
        });

    } catch (e) {
        console.log(e);
        return res.status(500).json({ message: "Could not create order" });
    }
});


router.get('/verifyOrder/:orderId', isAuthenticated, async (req, res) => {
    const cashFreeOrderId = req.params.orderId;
    const userId = req.user.id;

    try {
        const orders = await prisma.orders.findMany({
            where: { cashFreeOrderId, userId }
        });
        if (orders.length === 0) {
            return res.status(404).json({ message: "Order not found" });
        }

        const cashFreeRes = await fetch(`https://sandbox.cashfree.com/pg/orders/${cashFreeOrderId}`, {
            headers: {
                "x-api-version": "2026-01-01",
                "x-client-id": process.env.CASHFREE_APP_ID,
                "x-client-secret": process.env.CASHFREE_SECRET_KEY
            }
        });
        const cashFreeOrder = await cashFreeRes.json();
        if (!cashFreeRes.ok) throw new Error(cashFreeOrder.message);

        if (cashFreeOrder.order_status !== "PAID") {
            return res.json({ order_status: cashFreeOrder.order_status });
        }

        for (const order of orders) {
            await markPaid(order);
        }

        const unpaidSellers = await prisma.orders.findMany({
            where: { cashFreeOrderId, userId, status: "PAID", payoutStatus: "NOT_SENT" },
            include: {
                book: { select: { author: { select: { id: true, name: true, upiId: true } } } }
            }
        });

        for (const order of unpaidSellers) {
            try {
                await paySeller(order);
            } catch (e) {
                console.log("Payout failed:", e.message);
            }
        }
        return res.json({ order_status: "PAID" });

    } catch (e) {
        console.log(e);
        return res.status(500).json({ message: "Could not verify order" });
    }
});

module.exports = { orderRoute: router };