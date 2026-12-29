using './main.bicep'

param location = 'eastus2'
param siteName = 'swa-ethan-portfolio'
param acsName = 'acs-ethan-portfolio-uk'
param emailServiceName = 'acsemail-ethan-portfolio-uk'
param storageAccountName = 'stethanportfoliouk'
param logAnalyticsName = 'law-ethan-portfolio'
param appInsightsName = 'appi-ethan-portfolio'
param acsDataLocation = 'UK'
param skuName = 'Free'
param contactRecipientEmail = 'replace-me@example.com'
param tags = {
  workload: 'portfolio'
}
