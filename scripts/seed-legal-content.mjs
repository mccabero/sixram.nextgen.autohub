/**
 * Run with: node scripts/seed-legal-content.mjs
 * Seeds realistic HTML dummy content for Terms & Conditions and Privacy Policy.
 */

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const settingsPath = resolve(__dirname, '../uploads/login/login-settings.json')

const termsAndConditions = `
<h1>Terms and Conditions</h1>
<p><strong>Effective Date:</strong> January 1, 2025 &nbsp;|&nbsp; <strong>Last Updated:</strong> November 1, 2025</p>
<p>These Terms and Conditions ("Terms") govern your access to and use of the Golden Wrench Car Care Opc. service management platform ("Platform"). By accessing or using the Platform, you agree to be bound by these Terms. If you do not agree, you must not use the Platform.</p>

<h2>1. Acceptance of Terms</h2>
<p>By logging into or using the Platform, you confirm that you are an authorized employee or representative of Golden Wrench Car Care Opc. ("Company") and that you have read, understood, and agreed to these Terms. Unauthorized use of the Platform is strictly prohibited.</p>

<h2>2. Platform Use and Access</h2>
<p>Access to the Platform is granted solely for internal business operations of the Company, including but not limited to:</p>
<ul>
  <li>Managing customer records, vehicles, and service histories</li>
  <li>Processing job orders, estimates, invoices, and payments</li>
  <li>Managing inventory, products, and supplier information</li>
  <li>Generating reports and monitoring business performance</li>
  <li>Administering user accounts and system configuration</li>
</ul>
<p>You agree not to use the Platform for any purpose outside of authorized business operations.</p>

<h2>3. User Accounts and Credentials</h2>
<p>Each user is assigned a unique account with a designated email address and password. You are responsible for:</p>
<ul>
  <li>Keeping your login credentials confidential and secure</li>
  <li>Not sharing your account with any other person</li>
  <li>Immediately reporting any unauthorized access or suspected security breach to your administrator</li>
  <li>All activities that occur under your account</li>
</ul>
<p>The Company reserves the right to suspend or revoke access to any account at any time without prior notice if a violation of these Terms is suspected.</p>

<h2>4. Acceptable Use Policy</h2>
<p>When using the Platform, you agree not to:</p>
<ul>
  <li>Access, modify, or delete records belonging to other users without proper authorization</li>
  <li>Attempt to bypass, disable, or circumvent any security or access control features</li>
  <li>Upload, transmit, or store any malicious code, viruses, or harmful data</li>
  <li>Use the Platform in any manner that could damage, disable, or impair its functionality</li>
  <li>Export, copy, or distribute any data from the Platform outside of authorized business use</li>
  <li>Engage in any activity that violates applicable Philippine laws and regulations</li>
</ul>

<h2>5. Data Accuracy and Integrity</h2>
<p>Users are responsible for the accuracy and completeness of all data entered into the Platform. The Company shall not be held liable for any errors, inaccuracies, or omissions in data entered by users. Users must ensure that all customer information, financial records, and transaction data are recorded correctly and in a timely manner.</p>

<h2>6. Intellectual Property</h2>
<p>All content, features, and functionality of the Platform — including but not limited to software, text, graphics, logos, and user interface designs — are the exclusive property of Golden Wrench Car Care Opc. and its licensors. You may not reproduce, modify, distribute, or create derivative works without express written permission from the Company.</p>

<h2>7. Confidentiality</h2>
<p>All information accessed through the Platform — including customer data, financial records, pricing, supplier details, and business operations data — is strictly confidential. You agree to maintain the confidentiality of all such information during and after your employment or engagement with the Company, in accordance with applicable data privacy laws.</p>

<h2>8. Limitation of Liability</h2>
<p>To the maximum extent permitted by law, the Company shall not be liable for any indirect, incidental, special, consequential, or punitive damages arising out of or related to your use of or inability to use the Platform, including loss of data, business interruption, or loss of revenue.</p>

<h2>9. Termination</h2>
<p>The Company may terminate or suspend your access to the Platform immediately, without prior notice, for conduct that the Company believes violates these Terms or is otherwise harmful to the Company, its customers, or any third party. Upon termination, all rights granted to you under these Terms will immediately cease.</p>

<h2>10. Amendments</h2>
<p>The Company reserves the right to modify these Terms at any time. Updated Terms will be posted on this page with a revised effective date. Continued use of the Platform after any changes constitutes your acceptance of the new Terms.</p>

<h2>11. Governing Law</h2>
<p>These Terms shall be governed by and construed in accordance with the laws of the Republic of the Philippines. Any disputes arising under these Terms shall be subject to the exclusive jurisdiction of the courts of Quezon City, Metro Manila.</p>

<h2>12. Contact</h2>
<p>For questions or concerns regarding these Terms, please contact the system administrator or the Company's authorized representative.</p>
<p><strong>Golden Wrench Car Care Opc.</strong><br>Email: admin@goldenwrenchcarcare.com<br>Phone: +63 (2) 8XXX-XXXX</p>
`.trim()

const privacyPolicy = `
<h1>Privacy Policy</h1>
<p><strong>Effective Date:</strong> January 1, 2025 &nbsp;|&nbsp; <strong>Last Updated:</strong> November 1, 2025</p>
<p>Golden Wrench Car Care Opc. ("Company", "we", "us", or "our") is committed to protecting the privacy and security of personal information processed through our internal service management platform ("Platform"). This Privacy Policy explains how we collect, use, store, and safeguard personal data in compliance with Republic Act No. 10173, otherwise known as the <strong>Data Privacy Act of 2012</strong> of the Philippines.</p>

<h2>1. Scope of This Policy</h2>
<p>This Privacy Policy applies to all authorized users of the Platform, including employees, service advisors, technicians, and administrators of Golden Wrench Car Care Opc. It also applies to the personal data of customers and other individuals whose information is recorded in the Platform in connection with our automotive service operations.</p>

<h2>2. Personal Information We Collect</h2>
<p>Through the Platform, we collect and process the following categories of personal information:</p>
<ul>
  <li><strong>Customer Information:</strong> Full name, contact number, email address, home or business address, and vehicle information</li>
  <li><strong>Vehicle Records:</strong> Plate number, make, model, year, engine number, chassis number, and service history</li>
  <li><strong>Transaction Records:</strong> Job orders, inspection reports, estimates, invoices, payment history, and deposits</li>
  <li><strong>Employee Information:</strong> Name, email address, role, PIN, contact details, and system activity logs</li>
  <li><strong>System Usage Data:</strong> Login timestamps, IP addresses, and actions performed within the Platform</li>
</ul>

<h2>3. Purpose and Legal Basis for Processing</h2>
<p>We process personal information for the following legitimate purposes:</p>
<ul>
  <li>Providing automotive repair and maintenance services to our customers</li>
  <li>Managing job orders, invoices, payments, and financial records</li>
  <li>Ensuring the security and integrity of our business operations</li>
  <li>Complying with legal, regulatory, and tax obligations under Philippine law</li>
  <li>Communicating with customers regarding their vehicles and service appointments</li>
  <li>Managing employee accounts, roles, and access privileges within the Platform</li>
  <li>Generating operational reports and analytics to improve business performance</li>
</ul>

<h2>4. Data Sharing and Disclosure</h2>
<p>We do not sell, trade, or rent personal information to third parties. We may share personal information only in the following circumstances:</p>
<ul>
  <li><strong>Service Providers:</strong> With trusted third-party service providers who assist in operating the Platform (e.g., cloud hosting, storage), under strict confidentiality agreements</li>
  <li><strong>Legal Compliance:</strong> When required by law, court order, or government authority under applicable Philippine regulations</li>
  <li><strong>Business Protection:</strong> To protect the rights, property, or safety of the Company, its employees, customers, or the public</li>
</ul>
<p>All third-party providers are required to maintain the confidentiality and security of personal data in accordance with the Data Privacy Act of 2012.</p>

<h2>5. Data Security</h2>
<p>We implement appropriate technical and organizational security measures to protect personal information against unauthorized access, alteration, disclosure, or destruction. These measures include:</p>
<ul>
  <li>Role-based access control (RBAC) to restrict data access based on job function</li>
  <li>Password hashing using industry-standard cryptographic algorithms</li>
  <li>Secure transmission of data using encrypted connections (HTTPS/TLS)</li>
  <li>Regular review of user access privileges and system activity logs</li>
  <li>Restricted physical and logical access to servers and databases</li>
</ul>
<p>While we take all reasonable steps to protect your information, no system is completely immune to security risks. In the event of a data breach, we will notify affected individuals and the National Privacy Commission as required by law.</p>

<h2>6. Data Retention</h2>
<p>We retain personal information for as long as necessary to fulfill the purposes outlined in this Privacy Policy, or as required by applicable law, whichever is longer. Customer and transaction records are retained for a minimum period consistent with our tax and regulatory obligations. Employee records are retained for the duration of employment and for the legally required period thereafter.</p>
<p>When personal information is no longer required, it will be securely disposed of or anonymized in accordance with our data retention procedures.</p>

<h2>7. Rights of Data Subjects</h2>
<p>Under the Data Privacy Act of 2012, individuals whose personal information is processed by us have the following rights:</p>
<ul>
  <li><strong>Right to be Informed:</strong> To know how your personal information is collected and used</li>
  <li><strong>Right of Access:</strong> To request a copy of the personal information we hold about you</li>
  <li><strong>Right to Rectification:</strong> To request correction of inaccurate or incomplete personal information</li>
  <li><strong>Right to Erasure:</strong> To request deletion of personal information, subject to legal retention requirements</li>
  <li><strong>Right to Object:</strong> To object to the processing of your personal information in certain circumstances</li>
  <li><strong>Right to Data Portability:</strong> To receive your personal information in a structured, commonly used format</li>
</ul>
<p>To exercise any of these rights, please contact our Data Protection Officer using the details below.</p>

<h2>8. Cookies and System Logs</h2>
<p>The Platform uses session tokens and system logs to authenticate users and maintain secure sessions. These are stored locally and in our secure database, and are not used for advertising or tracking purposes outside of the Platform.</p>

<h2>9. Changes to This Privacy Policy</h2>
<p>We may update this Privacy Policy from time to time to reflect changes in our practices or applicable laws. The updated policy will be posted on this page with a revised effective date. We encourage users to review this policy periodically.</p>

<h2>10. Contact and Data Protection Officer</h2>
<p>For questions, concerns, or requests related to this Privacy Policy or the exercise of your data privacy rights, please contact:</p>
<p>
  <strong>Data Protection Officer</strong><br>
  Golden Wrench Car Care Opc.<br>
  Email: privacy@goldenwrenchcarcare.com<br>
  Phone: +63 (2) 8XXX-XXXX<br>
  Address: [Company Address], Metro Manila, Philippines
</p>
<p>You may also file a complaint with the <strong>National Privacy Commission (NPC)</strong> at <a href="https://www.privacy.gov.ph">www.privacy.gov.ph</a> if you believe your data privacy rights have been violated.</p>
`.trim()

// Read existing settings or start fresh
let existing = {}
if (existsSync(settingsPath)) {
  try {
    existing = JSON.parse(readFileSync(settingsPath, 'utf8'))
  } catch {
    console.warn('Could not parse existing settings — starting fresh.')
  }
}

const updated = {
  ...existing,
  termsAndConditions,
  privacyPolicy,
}

mkdirSync(dirname(settingsPath), { recursive: true })
writeFileSync(settingsPath, JSON.stringify(updated, null, 2), 'utf8')

console.log('Legal content seeded successfully.')
console.log(`File written to: ${settingsPath}`)
