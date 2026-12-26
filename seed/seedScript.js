
// Seed settings come from .env (see .env.example); the fallbacks are the defaults
const baseUrl = process.env.OPEN_LIBRARY_URL || "https://openlibrary.org";
const coversUrl = process.env.OPEN_LIBRARY_COVERS_URL || "https://covers.openlibrary.org";
const searchQuery = process.env.SEED_SEARCH_QUERY || "programming";
const bookLimit = Number(process.env.SEED_BOOK_LIMIT) || 20;
const bookStock = Number(process.env.SEED_BOOK_STOCK) || 10;
const bookPrice = Number(process.env.SEED_BOOK_PRICE) || 299;
const authorEmailDomain = process.env.SEED_AUTHOR_EMAIL_DOMAIN || "authors.example.invalid";
const authorUpiId = process.env.SEED_AUTHOR_UPI_ID || "success@upi";

const { prisma } = require("../lib/prisma");
const { hashPassword } = require("../helpers/authHelper")

async function fetchCoverImage(coverId) {
    if (!coverId) return null;

    return `${coversUrl}/b/id/${coverId}-L.jpg`;
}

async function fetchDescriptionData(bookKey) {
    const response = await fetch(`${baseUrl}${bookKey}.json`);

    const descriptions = await response.json();

    return descriptions.description?.value
        || descriptions.description
        || null;
}

async function fetchBooksData() {
    const response = await fetch(
        `${baseUrl}/search.json?q=${encodeURIComponent(searchQuery)}&limit=${bookLimit}`
    );

    const booksData = await response.json();

    const finalBooksSeedData = await Promise.all(
        booksData.docs.map(async (book) => {

            const thumbnail = await fetchCoverImage(book.cover_i);
            const description = await fetchDescriptionData(book.key);

            return {
                title: book.title,
                author_name: book.author_name,
                first_publish_year: book.first_publish_year,
                description: description,
                thumbnail: thumbnail,
                stock: bookStock,
                price: bookPrice
            };
        })
    );

    return finalBooksSeedData;
}

async function addAuthor(authorNames) {

    const authorName = authorNames?.[0] || "Unknown Author";

    const email = `${authorName.toLowerCase().replace(/[^a-z0-9]+/g, ".")}@${authorEmailDomain}`;

    const hashedPassword = await hashPassword(process.env.SEED_AUTHOR_PASSWORD);

    const author = await prisma.user.upsert({
        where: { email },
        update: {},
        create: {
            name: authorName,
            email: email,
            password: hashedPassword,
            upiId: authorUpiId
        }
    });

    return author.id;
}

async function seedBook(book) {

    const authorId = await addAuthor(book.author_name);

    const thumbnail = await prisma.thumbnails.create({
        data: {
            thumbnailPath: book.thumbnail
        }
    });

    const newBook = await prisma.book.create({
        data: {
            title: book.title,
            description: book.description,
            price: book.price,
            stock: book.stock,
            authorId: authorId,
            thumbnailId: thumbnail.id
        }
    });

    return newBook;
}

async function seedDb() {

    console.log("Seeding data...");

    try {
        // authors seeded before upiId existed
        await prisma.user.updateMany({
            where: { email: { endsWith: `@${authorEmailDomain}` }, upiId: null },
            data: { upiId: authorUpiId }
        });

        const booksSeedData = await fetchBooksData();

        for (const book of booksSeedData) {

            if (!book.thumbnail) continue;

            const existingBook = await prisma.book.findUnique({
                where: { title: book.title }
            });

            if (existingBook) {
                console.log(`Already exists: ${book.title}`);
                continue;
            }

            const newBook = await seedBook(book);

            console.log(`Seeded: ${newBook.title}`);
        }

        console.log("Database seeding completed!");

    } catch (error) {
        console.log("Seeding error:", error);
    }
}


module.exports = { seedDb };
