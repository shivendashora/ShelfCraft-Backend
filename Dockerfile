# Base image for Node.js
FROM node:24-alpine

# Working directory
WORKDIR /app

# Copy package.json and package-lock.json first for layer caching
COPY package*.json ./

# Install dependencies
RUN npm install

# Copy the application code (node_modules/.env excluded via .dockerignore)
COPY . .

# Folder multer writes uploads into (uploads are not copied into the image)
RUN mkdir -p uploads

# Generate the Prisma client for the container's platform
RUN npx prisma generate

EXPOSE 8000

CMD ["npm", "start"]
