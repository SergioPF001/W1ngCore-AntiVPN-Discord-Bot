# Usar Node.js 24
FROM node:24

# Establecer el directorio de trabajo
WORKDIR /app

# Copiar archivos de dependencias
COPY package*.json ./

# Instalar dependencias
RUN npm install

# Copiar el resto del proyecto
COPY . .

# Construir el proyecto
RUN npm run build

# Exponer un puerto diferente (no 3001)
EXPOSE 3100

# Ejecutar el bot
CMD ["npm", "run", "start"]
