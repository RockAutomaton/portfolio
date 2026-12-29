using './main.bicep'

param location = 'westeurope'
param siteName = 'swa-ethan-portfolio'
param acsName = 'acs-ethan-portfolio-uk'
param emailServiceName = 'acsemail-ethan-portfolio-uk'
param acsDataLocation = 'UK'
param skuName = 'Free'
param contactRecipientEmail = 'replace-me@example.com'
param tags = {
  workload: 'portfolio'
}
