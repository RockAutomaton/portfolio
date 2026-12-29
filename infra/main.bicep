targetScope = 'resourceGroup'

@description('Azure region for the Static Web App control plane (static assets are served globally from edge nodes).')
@allowed([
  'westeurope'
  'eastus2'
  'centralus'
  'westus2'
  'eastasia'
])
param location string = 'eastus2'

@description('Name of the Azure Static Web App.')
param siteName string = 'swa-ethan-portfolio'

@description('Globally unique name for the Azure Communication Services resource.')
param acsName string = 'acs-ethan-portfolio'

@description('Globally unique name for the Email Communication Service resource.')
param emailServiceName string = 'acsemail-ethan-portfolio'

@description('Data residency location for Azure Communication Services.')
param acsDataLocation string = 'UK'

@description('Static Web App SKU tier.')
@allowed([
  'Free'
  'Standard'
])
param skuName string = 'Free'

@description('Private inbox address that receives contact form enquiries (stored only in SWA app settings).')
@secure()
param contactRecipientEmail string

@description('Optional resource tags applied to all resources.')
param tags object = {}

resource emailService 'Microsoft.Communication/emailServices@2025-09-01' = {
  name: emailServiceName
  location: 'global'
  tags: tags
  properties: {
    dataLocation: acsDataLocation
  }
}

resource emailDomain 'Microsoft.Communication/emailServices/domains@2025-09-01' = {
  parent: emailService
  name: 'AzureManagedDomain'
  location: 'global'
  tags: tags
  properties: {
    domainManagement: 'AzureManaged'
    userEngagementTracking: 'Disabled'
  }
}

resource acs 'Microsoft.Communication/communicationServices@2025-09-01' = {
  name: acsName
  location: 'global'
  tags: tags
  properties: {
    dataLocation: acsDataLocation
    linkedDomains: [
      emailDomain.id
    ]
  }
}

resource staticWebApp 'Microsoft.Web/staticSites@2025-03-01' = {
  name: siteName
  location: location
  tags: tags
  sku: {
    name: skuName
    tier: skuName
  }
  properties: {
    allowConfigFileUpdates: true
    stagingEnvironmentPolicy: 'Enabled'
  }
}

resource staticWebAppSettings 'Microsoft.Web/staticSites/config@2025-03-01' = {
  parent: staticWebApp
  name: 'appsettings'
  properties: {
    COMMUNICATION_SERVICES_CONNECTION_STRING: acs.listKeys().primaryConnectionString
    ACS_SENDER_ADDRESS: 'DoNotReply@${emailDomain.properties.mailFromSenderDomain}'
    CONTACT_RECIPIENT_EMAIL: contactRecipientEmail
  }
}

@description('Resource ID of the Static Web App.')
output staticWebAppId string = staticWebApp.id

@description('Name of the Static Web App.')
output staticWebAppName string = staticWebApp.name

@description('Default hostname assigned to the Static Web App.')
output defaultHostname string = staticWebApp.properties.defaultHostname

@description('Public HTTPS URL of the portfolio site.')
output siteUrl string = 'https://${staticWebApp.properties.defaultHostname}'

@description('Azure-managed sender address used by the contact form API.')
output acsEmailSenderAddress string = 'DoNotReply@${emailDomain.properties.mailFromSenderDomain}'
