const path = require("path");
const ejs = require("ejs");
const transporter = require("../config/nodeMailer");

const sendMail = async ({ email, subject, template, data }) => {
    const templatePath = path.join(__dirname, "../templates", `${template}.ejs`);
    const html = await ejs.renderFile(templatePath, data);

    await transporter.sendMail({
        from: process.env.NODEMAILER_EMAIL,
        to: email,
        subject,
        html,
    });
};

module.exports = sendMail;
